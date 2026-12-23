// 橋匠芮 and the old tool cabinet: the 1A2B side quest of floors/floor-024/quests/sluice-lock.md. It starts once the side channel is open, takes four wheels and a
// "試鎖" button, keeps every try, and has no limit, no fee and no skip. The chest tools cannot open the cabinet. The reward is written once.
// The dialogue is the box the board and the shops use. No DOM and no Three.js here.
import { keys } from './store.js';
import { createSluiceLock } from './sluice-lock.js';
import { ruler } from './ruler-data.js';
import { flags, setFlag } from './flags.js';
import { items as known } from './drops-data.js';
import { stack, slots } from './bag.js';

const names = id => known[id]?.[0] ?? id;
const mistakes = {repeat_digit:'四個數字不能重複，請修正',bad_guess:'四個輪盤都要填上數字',finished:'櫃門已經打開了'};

// `ctx`: store, bag, wallet, sfx, say(text), open() -> true once the side channel is open (flag_f024_channel_open), busy(), rng.
export function createRuler(ctx) {
  const {store,bag,wallet,sfx} = ctx;
  let phase = 'none', seen = {back:false,left:false,right:false}, screen = null, locked = false, warning = '', note = '', wheels = [0,1,2,3];
  try {
    const raw = store?.getItem(keys.ruler) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || !['none','asked','plan','done'].includes(data.phase)) throw Error();
      phase = data.phase; seen = {back:Boolean(data.seen?.back),left:Boolean(data.seen?.left),right:Boolean(data.seen?.right)};
    }
  } catch { locked = true; warning = '橋匠芮的支線紀錄無法讀取，已保留原資料'; }
  const lock = createSluiceLock({store,rng:ctx.rng,key:'floor-024:ruler-lock',secret:ruler.secret,rules:{length:4,unique:true,maxTries:0,hintAfter:0,skipAfter:0}});
  const save = () => {
    if (locked) return;
    try { store?.setItem(keys.ruler,JSON.stringify({version:1,phase,seen})); } catch { warning = '本次支線進度未保存'; }
  };
  const room = id => bag.count(id) ? bag.count(id) < stack : bag.items(known[id]?.[1] ?? 'material').length < slots;
  const say = text => ctx.say?.(text);
  const back = {label:'離開',to:'leave'};
  const page = (title, text, choices, extra = {}) => ({title,text,note,chart:false,skip:true,next:'',choices,...extra});
  const journal = () => ['back','left','right'].filter(k => seen[k]).map(k => ruler.clues[k]).join('\n');
  const history = () => lock.game.state.history.map(h => h.guess+'　'+h.a+'A'+h.b+'B').join('\n');

  const npcPage = () => {
    if (phase === 'none') return page(ruler.name,'「'+ruler.lines.ask+'」',[{label:'替妳找底圖',to:'accept'},{label:'再想想',to:'leave'}]);
    if (phase === 'asked') return page(ruler.name,'「'+ruler.lines.again+'」\n\n'+journal(),[back]);
    if (phase === 'plan') return page(ruler.name,'你把底圖交給芮。\n「'+ruler.lines.turnIn+'」\n\n首次交件：'+ruler.reward.col+' Col、'+Object.entries(ruler.reward.items).map(([i,n]) => names(i)+' ×'+n).join('、'),
      [{label:'交出底圖',to:'turn',big:true},back]);
    return page(ruler.name,'「'+ruler.lines.done+'」\n\n底圖：'+ruler.plan,[back]);
  };
  const cabinetPage = () => {
    if (phase === 'plan' || phase === 'done') return page('舊水閘的工具櫃','櫃門開著，底圖已經收進支線日誌。\n'+ruler.plan,[back]);
    return page('舊水閘的工具櫃','櫃門鎖著，四個輪盤等著對齊。寶箱的撬鎖與開鎖工具都打不開它。\n\n支線日誌：\n'+journal(),
      [{label:'看左鉸鏈',to:'left'},{label:'看右鉸鏈',to:'right'},{label:'轉動輪盤',to:'wheels'},back]);
  };
  const wheelPage = () => page('工具櫃｜輪盤','輪盤 '+wheels.join(' ')+'\nA：數字與位置都對　B：數字對但位置錯\n'+(history() || '還沒試過。')+'\n\n'+journal(),
    [...wheels.map((d,i) => ({label:String(d),to:'wheel:'+i,big:true})),{label:'試鎖',to:'try',big:true},{label:'返回',to:'cabinet'}]);
  const pages = {npc:npcPage,cabinet:cabinetPage,wheels:wheelPage};
  const go = (p, text = '') => { screen = {page:p}; note = text; sfx?.play('quest-page'); return true; };

  function choose(to) {
    if (screen === null) return false;
    if (to === 'leave') { screen = null; note = ''; return true; }
    if (screen.page === 'npc') {
      if (to === 'accept' && phase === 'none') { phase = 'asked'; seen.back = true; save(); sfx?.play('quest-accept'); screen = null; say('接下支線：替橋匠芮找底圖（工具櫃在舊水閘石階頂端）'); return true; }
      if (to === 'turn' && phase === 'plan') {
        if (!Object.keys(ruler.reward.items).every(room)) { note = '背包放不下獎勵，先騰出位置再來'; sfx?.play('inventory-full'); return true; }
        phase = 'done'; save(); setFlag(store,flags.sluiceRulerDone);
        wallet.add(ruler.reward.col);
        for (const [id,n] of Object.entries(ruler.reward.items)) bag.add(id,n);
        sfx?.play('quest-complete'); screen = null; say('支線完成：得 '+ruler.reward.col+' Col、針葉硬木、撬鎖工具');
        return true;
      }
      return false;
    }
    if (screen.page === 'cabinet') {
      if (phase !== 'asked') return false;
      if (to === 'left' || to === 'right') { seen[to] = true; save(); return go('cabinet',ruler.clues[to]); }
      if (to === 'wheels') return go('wheels');
      return false;
    }
    if (screen.page === 'wheels') {
      if (to === 'cabinet') return go('cabinet');
      if (to.startsWith('wheel:')) { const i = Number(to.slice(6)); if (!(i >= 0 && i < 4)) return false; wheels[i] = (wheels[i]+1)%10; note = ''; return true; }
      if (to === 'try') {
        const r = lock.guess(wheels.join(''));
        if (r.ok === false) { note = mistakes[r.reason] ?? '這組不能試'; sfx?.play('inventory-full'); return true; }
        if (r.solved) { phase = 'plan'; save(); sfx?.play('xp-gain'); return go('cabinet'); }
        note = wheels.join('')+'：'+r.a+'A'+r.b+'B'; sfx?.play('quest-page');
        return true;
      }
    }
    return false;
  }

  return {
    get opened() { return screen !== null; },
    get warning() { return warning; },
    get phase() { return phase; },
    get seen() { return {...seen}; },
    get wheels() { return [...wheels]; },
    lock,
    get message() { return phase === 'asked' ? '支線：到舊水閘石階頂端的工具櫃找底圖' : phase === 'plan' ? '支線：把底圖交給橋匠芮' : ''; },
    spots() {
      const out = [];
      if (ctx.open?.() || phase !== 'none') out.push({name:'ruler:npc',center:ruler.center,reach:ruler.reach,label:ruler.label});
      if (phase !== 'none') out.push({name:'ruler:cabinet',center:ruler.cabinet.center,reach:ruler.cabinet.reach,label:ruler.cabinet.label});
      return out;
    },
    use(name) {
      if (screen !== null || ctx.busy?.()) return false;
      if (name === 'ruler:npc') { if (!ctx.open?.() && phase === 'none') return false; note = ''; return go('npc'); }
      if (name === 'ruler:cabinet') { if (phase === 'none') return false; note = ''; return go('cabinet'); }
      return false;
    },
    view() { return screen === null ? null : pages[screen.page](); },
    advance() { return false; },
    choose,
    skip() { screen = null; note = ''; return true; },
    update() {},
    flush: save
  };
}
