// The year-end event: three commissions on their own page, five pieces, and the record of the season. No DOM and no Three.js here.
// Its dialogue has the shape of the board's (title, text, note, skip, next, choices), so the HUD draws it like any other.
import { keys } from './store.js';
import { seasonOf, items, keepIds, capCol, marks, windward, givers, ropes, quests, order } from './winter-data.js';

const record = () => ({version:1,seasons:{}});
const fresh = () => ({q:{},ropes:[],horn:false,mark:'',col:0,rewarded:[]});

// A memory that stands in for the bag and the wallet while the event is only previewed: nothing real is written.
function stage() {
  const held = {}, bag = {count:id => held[id] ?? 0,add(id,n = 1) { held[id] = (held[id] ?? 0)+n; return true; },remove(id,n = 1) { if ((held[id] ?? 0) < n) return false; held[id] -= n; return true; }};
  let col = 0;
  return {bag,wallet:{get col() { return col; },add(n) { col += n; return true; },spend(n) { col -= n; return true; }}};
}

// `ctx`: store, bag, wallet, sfx, now() -> Date, mode ('' by the calendar, 'preview', 'off'), grant({exp,item,col}) is not used: no experience comes from here.
// `mid(routeId)` -> [x,y] gives the middle of a road when the map knows it.
export function createWinter(ctx) {
  const now = ctx.now ?? (() => new Date()), mode = ctx.mode ?? '', preview = mode === 'preview';
  const fake = preview ? stage() : null, bag = fake?.bag ?? ctx.bag, wallet = fake?.wallet ?? ctx.wallet, sfx = ctx.sfx;
  const memory = {};
  const store = preview ? {getItem:k => memory[k] ?? null,setItem(k,v) { memory[k] = v; }} : ctx.store;
  let data = record(), locked = false, warning = '', screen = null, shown = null, pulls = 0, tidied = false;
  try {
    const raw = store?.getItem(keys.winter) ?? null;
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 1 || !parsed.seasons || typeof parsed.seasons !== 'object') throw Error();
      data = parsed;
    }
  } catch { locked = true; warning = '年末活動紀錄無法讀取，已保留原資料'; }
  const season = () => preview ? 0 : seasonOf(now());
  const open = () => mode !== 'off' && (preview || season() !== null);
  const mine = () => { const y = String(season()); return data.seasons[y] ?? (data.seasons[y] = fresh()); };
  const state = id => mine().q[id] ?? (quests[id].requires?.every(r => mine().q[r] === 'done') ?? true ? 'open' : 'locked');
  const has = id => bag.count(id) > 0;
  const save = () => {
    if (locked) throw Error('locked');
    store.setItem(keys.winter,JSON.stringify(data));
  };

  // The real world mutates bag and wallet first and the record last; a failure on the way puts everything back.
  function award(id) {
    const q = quests[id], rec = mine(), taken = [], given = [];
    const before = JSON.stringify(rec), earn = Math.max(0,Math.min(q.col,capCol-rec.col));
    let paid = false;
    const undo = () => {
      for (const i of given) bag.remove(i);
      for (const i of taken) bag.add(i);
      if (paid) wallet.spend(earn);
      Object.keys(rec).forEach(k => delete rec[k]);
      Object.assign(rec,JSON.parse(before));
    };
    try {
      for (const i of q.consumes ?? []) { if (!bag.remove(i)) throw Error('missing '+i); taken.push(i); }
      for (const i of q.items) { if (!bag.add(i)) throw Error('full'); given.push(i); }
      if (earn) { if (!wallet.add(earn)) throw Error('col'); paid = true; }
      rec.q[id] = 'done';
      rec.col += earn;
      rec.rewarded.push(id);
      save();
      return {ok:true,earn};
    } catch (error) {
      undo();
      return {ok:false,reason:error.message};
    }
  }
  function finish(id, extra = '') {
    const rec = mine();
    if (state(id) === 'done' || rec.rewarded.includes(id)) return say(done(id));
    const result = award(id);
    if (!result.ok) {
      shown = result.reason === 'full' ? '背包已滿，騰出位置再來。' : result.reason.startsWith('missing') ? '少了該交的東西，先找齊再來。' : '這次沒有保存成功，什麼都沒有扣，稍後再試。';
      return true;
    }
    sfx?.play('quest-complete');
    sfx?.play('event-reward-bell');
    shown = givers[id]?.name ? givers[id].name+'：「'+quests[id].done+'」\n獲得 '+rewardText(id,result.earn)+extra : quests[id].done;
    return true;
  }
  const rewardText = (id, earn) => [earn ? earn+' Col' : '',...quests[id].items.map(i => items[i][0]+' ×1')].filter(Boolean).join('、');
  const done = id => givers[id].name+'：「'+quests[id].done+'」（已完成）';
  const say = text => { shown = text; return true; };
  const back = {label:'離開',to:'leave'};

  function ask(id) {
    const q = quests[id], st = state(id), rec = mine();
    const title = q.title+'（'+q.type+'）';
    if (st === 'done') return {title,text:done(id),choices:[back]};
    if (st === 'locked') return {title,text:givers[id].name+'：「前兩張委託都完成之後再來找我。」',choices:[back]};
    if (st === 'open') return {title,text:givers[id].name+'：「'+q.ask+'」\n報酬：'+rewardText(id,Math.min(q.col,capCol-rec.col)),choices:[{label:'接取',to:'accept'},back]};
    if (id === 'wind') {
      const n = rec.ropes.length;
      if (n < 3) return {title,text:'風繩已拉 '+n+'/3（港口繫船柱、西岸石道中段、廣場桅杆）。',choices:[back]};
      return {title,text:givers[id].name+'：「三條繩都拉過了，風是從哪邊來的？」',choices:[...['西北','東南','東北'].map(w => ({label:w,to:'wind:'+w})),back]};
    }
    if (id === 'sail') {
      if (!(rec.horn && has('winter-horn'))) return {title,text:'還缺霜紋帆角。蘆葦淺灘背風的泥灣有隻背著舊帆的螃蟹，引牠到蘆屏後面，趁牠失風時剪斷廢線。',choices:[back]};
      return {title,text:givers[id].name+'：「帆角帶來了，燈罩要縫哪一種船紋？」',choices:[...Object.entries(marks).map(([k,name]) => ({label:name,to:'mark:'+k})),back]};
    }
    if (!(has('winter-wick') && has('winter-shade'))) return {title,text:'要有油蠟燈芯和船紋燈罩才能掛燈。',choices:[back]};
    return {title,text:'絞盤已拉到第 '+pulls+' 格。拉到第三道標記時固定。拉過頭繩子會滑回去，什麼都不會少。',choices:[{label:'拉一格',to:'pull'},{label:'固定絞盤',to:'hold'},back]};
  }
  function page() {
    return {title:'年末委託',text:'廣場年末委託（'+(preview ? '預覽，不給真實獎勵' : '本季每項只領一次')+'）\n'+order.map(id => '・'+quests[id].title+'　'+({open:'未接',taken:'進行中',done:'已完成',locked:'尚未開放'})[state(id)]+'　'+givers[id].name).join('\n')+'\n委託人在廣場西北的歸帆樹旁。',
      choices:[...(has('winter-lamp') ? [{label:'收藏',to:'keep'}] : []),{label:'離開',to:'leave'}]};
  }
  const facings = ['正面','右側','背面','左側'];
  function keep() {
    const mark = marks[mine().mark], turn = screen.turn ?? 0;
    return {title:'收藏｜掌心歸帆燈',text:'掌心歸帆燈（紀念物，沒有戰鬥屬性）\n燈罩船紋：'+(mark ?? '未選')+'\n目前看的是：'+facings[turn%4],note:'',chart:false,skip:true,next:'',choices:[{label:'轉動',to:'turn'},{label:'返回',to:'page'}]};
  }

  return {
    get mode() { return mode; },
    get open() { return open(); },
    get preview() { return preview; },
    get warning() { return warning; },
    get opened() { return screen !== null; },
    // The page that shows the lamp turns a model in the scene: null when it is not on screen.
    // The event's own bag (the real one, or the stand-in of the preview).
    get bag() { return bag; },
    get keeping() { return screen?.keep ? {turn:screen.turn ?? 0} : null; },
    get season() { return season(); },
    get cold() { return open(); },
    state:id => open() ? state(id) : 'closed',
    get col() { return mine().col; },
    get horn() { return Boolean(mine().horn); },
    get done() { return order.every(id => state(id) === 'done'); },
    // The boat-mark that the fir's low branch carries once the third commission is done.
    get hung() { return state('lamp') === 'done' ? (mine().mark || 'wave') : ''; },
    // Spots the story target mechanism understands; the ropes and the line only while they are wanted.
    spots(point) {
      if (!open()) return [];
      const rec = mine(), list = Object.entries(givers).map(([id,g]) => ({name:'winter:giver:'+id,center:g.center,reach:g.reach,label:'和'+g.name+'說話'}));
      if (state('wind') === 'taken') for (const [id,r] of Object.entries(ropes)) if (!rec.ropes.includes(id)) list.push({name:'winter:rope:'+id,center:ctx.mid?.(r.route) ?? r.center,reach:r.reach,label:r.label});
      if (ctx.crab?.reach(point ?? ctx.point?.())) list.push({name:'winter:cut',center:ctx.crab.pos,reach:2.8,label:'剪斷廢線'});
      return list;
    },
    // The crab was beaten in a fight: the same single horn as the cut line gives.
    defeated() {
      if (!open() || locked) return false;
      const rec = mine();
      ctx.crab?.retire();
      if (rec.horn) return false;
      if (!bag.add('winter-horn')) return false;
      rec.horn = true;
      try { save(); } catch { bag.remove('winter-horn'); rec.horn = false; warning = '本次年末紀錄未保存'; return false; }
      sfx?.play('pickup-rare');
      return true;
    },
    update() {
      if (open() && !locked && mine().horn) ctx.crab?.retire();
      if (preview || open() || tidied || mode === 'off' || locked) return;
      // The season is over: what was only for the commissions leaves the bag, the soup and the lamp stay.
      tidied = true;
      for (const id of ['winter-wick','winter-horn','winter-shade']) { const n = bag.count(id); if (n) bag.remove(id,n); }
    },
    openPage() { screen = {page:true}; shown = null; sfx?.play('quest-page'); },
    use(name) {
      if (!open() || screen !== null) return false;
      if (name === 'page') { this.openPage(); return true; }
      if (name === 'winter:cut') {
        const at = ctx.point(), rec = mine();
        if (!ctx.crab?.reach(at)) return false;
        screen = {cut:true};
        if (!rec.horn) {
          if (!bag.add('winter-horn')) { shown = '背包已滿，騰出位置再來剪。'; return true; }
          rec.horn = true;
          try { save(); } catch { bag.remove('winter-horn'); rec.horn = false; warning = '本次年末紀錄未保存'; shown = '這次沒有保存成功，稍後再試。'; return true; }
        }
        ctx.crab.cut(at);
        sfx?.play('pickup-rare');
        shown = '剪斷了拖在泥地的廢線。螃蟹帶著完整的甲殼走了，地上留下一片霜紋帆角。\n獲得 霜紋帆角 ×1';
        return true;
      }
      if (name.startsWith('winter:rope:')) {
        const id = name.slice(12), rec = mine();
        if (!ropes[id] || state('wind') !== 'taken' || rec.ropes.includes(id)) return false;
        rec.ropes.push(id);
        try { save(); } catch { rec.ropes.pop(); warning = '本次年末紀錄未保存'; return false; }
        screen = {rope:id};
        sfx?.play('quest-page');
        shown = '拉了'+ropes[id].name+'的風繩（'+rec.ropes.length+'/3）。繩子朝東南繃直。';
        return true;
      }
      if (name.startsWith('winter:giver:')) { screen = {giver:name.slice(13)}; pulls = 0; shown = null; sfx?.play('quest-page'); return true; }
      return false;
    },
    close() { screen = null; shown = null; },
    skip() { screen = null; shown = null; return true; },
    view() {
      if (screen === null) return null;
      if (shown) return {title:'年末委託',text:shown,note:'',chart:false,skip:true,next:'繼續',choices:[]};
      if (screen.keep) return keep();
      if (screen.page) return {...page(),note:'',chart:false,skip:true,next:''};
      if (!screen.giver) return null;
      return {...ask(screen.giver),note:preview ? '預覽模式：不寫入真實獎勵' : '',chart:false,skip:true,next:''};
    },
    advance() {
      if (!shown) return false;
      shown = null;
      if (screen?.rope || screen?.cut) screen = null;
      return true;
    },
    choose(to) {
      if (screen === null || shown) return false;
      if (to === 'leave') { screen = null; return true; }
      if (screen.page || screen.keep) {
        if (to === 'keep' && has('winter-lamp')) { screen = {keep:true,turn:0}; return true; }
        if (to === 'turn' && screen.keep) { screen.turn = (screen.turn+1)%4; return true; }
        if (to === 'page') { screen = {page:true}; return true; }
        return false;
      }
      const id = screen.giver;
      if (!id) return false;
      if (to === 'accept' && state(id) === 'open') {
        const rec = mine();
        rec.q[id] = 'taken';
        try { save(); } catch { delete rec.q[id]; warning = '本次年末紀錄未保存'; return false; }
        sfx?.play('quest-accept');
        return true;
      }
      if (state(id) !== 'taken') return false;
      if (id === 'wind' && to.startsWith('wind:') && mine().ropes.length === 3) {
        if (to.slice(5) !== windward) { shown = '燈匠朔：「再看看繩子往哪邊繃。」'; return true; }
        return finish(id);
      }
      if (id === 'sail' && to.startsWith('mark:') && marks[to.slice(5)] && mine().horn && has('winter-horn')) {
        const rec = mine(), prior = rec.mark;
        rec.mark = to.slice(5);
        const ok = finish(id,'\n船紋：'+marks[rec.mark]);
        if (state(id) !== 'done') rec.mark = prior;
        return ok;
      }
      if (id === 'lamp' && has('winter-wick') && has('winter-shade')) {
        if (to === 'pull') { pulls++; if (pulls > 3) { pulls = 0; shown = '拉過頭了，繩子滑了回去。什麼都沒有少，重新拉。'; } return true; }
        if (to === 'hold') {
          if (pulls !== 3) { shown = pulls < 3 ? '還沒到第三道標記。' : '標記不對。'; return true; }
          pulls = 0;
          const ok = finish(id,'\n船紋：'+(marks[mine().mark] ?? '未選'));
          return ok;
        }
      }
      return false;
    },
    // The marks and what a quest asks for, for the menu's quest record.
    log() {
      if (!open()) return [];
      return order.map(id => ({id,title:quests[id].title,state:state(id)}));
    },
    keep:id => keepIds.includes(id)
  };
}
