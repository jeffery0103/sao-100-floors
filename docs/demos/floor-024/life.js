// Life-skill spots of floor 24: fishing at the five waters and mining at the three veins, plus the one-at-a-time host that the herb spots and
// the two brewers (葛芸, 棠梨) use to run the shared minigames. Rules only; the panel is mounted by the caller (`ctx.mount`). No Three.js here.
// The shared module is imported only when minigame-flag.js is on, so a repo without docs/shared/minigames sends no request for it.
import { keys } from './store.js';
import { minigames as enabled } from './minigame-flag.js';
import { fishingSpots, fish, ores, talk, pickPrice, kits } from './life-data.js';
import { bands } from './folk-lines.js';

export const MG_URL = '../../shared/minigames/';
export const reach = 2.4;
const loading = {};
// The feature check: null when the flag is off (nothing is fetched) or the import fails.
export function loadMinigames(on = enabled, base = MG_URL) {
  if (!on) return Promise.resolve(null);
  loading[base] ??= Promise.all([import(base+'index.js'),import(base+'panel.js'),import(base+'sfx.js').catch(() => ({}))])
    .then(([core,panel,sounds]) => (core.createMinigame && panel.mountMinigamePanel ? {...core,mountMinigamePanel:panel.mountMinigamePanel,createMinigameSfx:sounds.createMinigameSfx} : null)).catch(() => null);
  return loading[base];
}

const two = n => String(n).padStart(2,'0');
const dayOf = d => d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
export const inHours = (h, w) => !w || (w[0] <= w[1] ? h >= w[0] && h < w[1] : h >= w[0] || h < w[1]);
// The fish that can bite here now: hour, weather and season (冬夜 only in the winter event).
export const fishHere = (zone, {hour, weather, winter = false}) => fish.filter(f => f.zones.includes(zone) && inHours(hour,f.hours) && f.weather.includes(weather) && (f.season === '全年' || winter));
// Who teaches which game; the two brewing counters share one lesson.
export const teachers = {fishing:'fishing_fisher',herbs:'herbs_herbalist',mining:'mining_smithy',alchemy:'alchemy_herbalist'};
// Where the gear comes from: 澄 at the harbour desk hands out the first fishing kit once, 岱衡 sells the pickaxe.
// The kit is asked for at the west end of the stall (by the first tray), clear of the logbook's reach in front of the counter.
// The pick is sold at the right end of 岱衡's counter: the middle, where the keeper stands, opens the smithy itself.
export const kitDesk = {center:[-433.6,3],reach:1.4}, pickDesk = {center:[-111.8,30.6],reach:1.2};
export const zoneNames = Object.fromEntries(fishingSpots.map(s => [s.zone,s.name]));

// `ctx`: mg (the loaded module or null), store, bag, sfx, hours(), weather(), winter(), bossDown(), fighting(), busy(), hurt(), say(text),
// names(id), mount(game,{title,names,onDone}) -> {destroy()}, caught(item,info), now() -> Date, seed() -> number, wallet.
export function createLife(ctx) {
  const {store,bag,sfx} = ctx, now = ctx.now ?? (() => new Date()), say = t => ctx.say?.(t);
  let game = null, panel = null, kind = null, onDone = null, lastHp = null, settled = false, lesson = null;
  const load = (key, fallback) => {
    try { const d = JSON.parse(store?.getItem(key) ?? 'null'); return d?.version === 1 ? d : fallback(); } catch { return fallback(); }
  };
  const fishing = load(keys.fishing,() => ({version:1,kit:0,caught:{},best:{}}));
  for (const id of Object.keys(fishing.caught ?? {})) if (!fish.some(f => f.item === id)) delete fishing.caught[id];
  const mining = load(keys.mining,() => ({version:1,day:'',used:{},next:{},pick:false}));
  const taught = load(keys.life,() => ({version:1,taught:{},said:{}}));
  const put = (key, data) => { try { store?.setItem(key,JSON.stringify(data)); } catch { /* the record is lost, play goes on */ } };
  const today = () => { const d = dayOf(now()); if (mining.day !== d) { mining.day = d; mining.used = {}; } };
  const veinState = o => { today(); return (mining.used[o.id] ?? 0) >= o.dailyLimit ? 'spent' : (mining.next[o.id] ?? 0) > now().getTime() ? 'respawning' : 'ready'; };

  // One line of a teacher for an event, taking turns inside the group.
  function line(group, event) {
    const g = talk[group], list = g?.lines.filter(l => l.event === event) ?? [];
    if (!list.length) return null;
    const n = taught.said[group+':'+event] ?? 0;
    taught.said[group+':'+event] = n+1; put(keys.life,taught);
    return g.name+'：「'+list[n % list.length].text+'」';
  }
  // Runs one minigame. `done(result)` is called once: success, skipped, fail or aborted. The first time of each game a lesson
  // of four lines comes first; the game starts when it is read (or skipped).
  let mgSfx = null, unhear = null;
  function play(type, opts, title, done, who = teachers[type]) {
    if (!ctx.mg || game || lesson) return null;
    if (!taught.taught[type] && talk[who]) {
      lesson = {type,opts,title,done,who};
      sfx?.play('quest-page');
      return {lesson:true,abort:() => skip()};
    }
    return begin(type,opts,title,done,who);
  }
  function begin(type, opts, title, done, who) {
    const g = ctx.mg.createMinigame(type,{...opts,seed:opts.seed ?? ctx.seed?.() ?? (Date.now() & 0x7fffffff)});
    if (!g) return null;
    game = g; kind = type; settled = false; lastHp = ctx.hurt?.() ?? null;
    onDone = r => { const e = r.status === 'fail' ? 'fail' : r.quality === 'perfect' ? 'perfect' : r.status === 'success' ? 'success' : null; done?.(r); const t = e && line(who,e); if (t) say(t); };
    g.on('success',() => settle(g.result())); g.on('fail',() => settle(g.result())); // abort ends in 'fail' too
    panel = ctx.mount?.(g,{title,names:opts.names}) ?? null;
    // The game's own sounds (casting, cutting, success, failure), at the page's effect volume and off with the sound switch.
    if (ctx.mg.createMinigameSfx) {
      mgSfx ??= ctx.mg.createMinigameSfx({volume:.8});
      const level = ctx.sfxLevel?.() ?? .8;
      mgSfx.setVolume(level); mgSfx.setEnabled(level > 0);
      unhear = mgSfx.attach(g);
    }
    sfx?.play('quest-page');
    return {game:g,abort:() => close()};
  }
  function settle(r) {
    if (settled) return;
    settled = true;
    const f = onDone;
    // The result banner of the panel stays a moment before the panel goes.
    const p = panel, stop = unhear; unhear = null;
    if (p && r.status !== 'aborted') setTimeout(() => { p.destroy?.(); stop?.(); },1400); else { p?.destroy?.(); stop?.(); }
    panel = null; game = null; kind = null; onDone = null;
    f?.(r);
  }
  // The lesson box: 「開始」 starts the game and marks the lesson read, 「先不了」 leaves it unread and gives back what the owner took.
  function skip() {
    if (game) return close();
    if (!lesson) return false;
    const l = lesson; lesson = null;
    if (l.replay) return true;
    l.done?.({status:'aborted',lesson:true}); // nothing was played: the owner gives everything back
    return true;
  }
  function go() {
    const l = lesson; lesson = null;
    taught.taught[l.type] = true; put(keys.life,taught);
    begin(l.type,l.opts,l.title,l.done,l.who);
    return true;
  }
  // Leaving midway: the game is aborted and its owner refunds what it took.
  function close() {
    if (!game) return false;
    const g = game;
    if (g.result().status === 'playing') g.abort();
    settle(g.result());
    return true;
  }

  function cast(spot) {
    if (spot.postBoss && (!ctx.bossDown?.() || ctx.fighting?.())) return say('閘室還不能釣魚'),true;
    const hour = ctx.hours(), weather = ctx.weather?.() ?? 'clear', species = fishHere(spot.zone,{hour,weather,winter:Boolean(ctx.winter?.())});
    if (!species.length) return say('這個時段與天氣，'+spot.name+'沒有魚上鉤'),true;
    if (fishing.kit < 1) return say('還沒有釣具，先到晨曦漁港找澄領一套'),true;
    if (bag.count('bait') < 1) return say('要先買蟹肉餌（繫舟雜貨店）才能下竿'),true;
    bag.remove('bait',1); // the bait goes with the cast; a snapped line does not give it back
    const at = {zone:spot.zone,hours:hour,weather};
    const kit = kits[Math.min(kits.length,fishing.kit)-1];
    const weighed = species.map(f => (['rare','legendary'].includes(f.rarity) ? {...f,weight:kit.rare} : f));
    play('fishing',{species:weighed,rod:kit.rod,zone:spot.zone,hour,weather,bait:true},'釣魚｜'+spot.name,r => {
      if ((r.status === 'success' || r.status === 'skipped') && r.item && bag.add(r.item,1)) {
        fishing.caught[r.item] = (fishing.caught[r.item] ?? 0)+1;
        if (r.size) fishing.best[r.item] = Math.max(fishing.best[r.item] ?? 0,r.size);
        put(keys.fishing,fishing); sfx?.play('pickup-common');
        say('釣到'+ctx.names(r.item)+(r.size ? '（'+r.size+' cm）' : ''));
        ctx.caught?.(r.item,{...at,quality:r.quality});
      } else say(r.status === 'aborted' ? '收竿了，餌沒有拿回來' : '魚跑了');
    });
    return true;
  }
  function dig(o) {
    if (!mining.pick) return say('沒有礦鎬，回鉚鐵鋪的岱衡有賣（'+pickPrice+' Col）'),true;
    const s = veinState(o);
    if (s === 'spent') return say(o.site+'今天已經挖了 '+o.dailyLimit+' 次'),true;
    if (s === 'respawning') return say(o.site+'的礦面還沒鬆開，晚點再來'),true;
    play('mining',{ore:o},'採礦｜'+o.site,r => {
      if (r.status === 'aborted') return say('放下了礦鎬');
      today(); mining.used[o.id] = (mining.used[o.id] ?? 0)+1; mining.next[o.id] = now().getTime()+o.respawn*60e3; put(keys.mining,mining);
      if ((r.status === 'success' || r.status === 'skipped') && bag.add(o.item,1)) { sfx?.play('pickup-common'); say('採到'+o.name+' ×1'); }
      else say('礦塊崩碎了，什麼也沒拿到');
    });
    return true;
  }

  return {
    get on() { return Boolean(ctx.mg); },
    get opened() { return Boolean(game || lesson); },
    get playing() { return kind; },
    get current() { return game; },
    get record() { return {fishing,mining}; },
    play,veinState,
    attach(m) { ctx.mg = m; },
    spots() {
      if (!ctx.mg) return [];
      return [
        ...(fishing.kit < kits.length ? [{name:'life:kit',...kitDesk,label:fishing.kit < 1 ? '向澄領取第一套釣具' : '向澄換'+kits[fishing.kit].tier+'級釣具（'+kits[fishing.kit].price+' Col）'}] : []),
        ...(!mining.pick ? [{name:'life:pick',...pickDesk,label:'向岱衡買礦鎬（'+pickPrice+' Col）'}] : []),
        ...fishingSpots.filter(s => !s.postBoss || ctx.bossDown?.()).map(s => ({name:'life:fish:'+s.zone,center:[s.x,s.y],reach,label:'釣魚（'+s.name+'）'})),
        ...ores.map(o => ({name:'life:ore:'+o.id,center:[o.x,o.y],reach,label:'採礦：'+o.name+(veinState(o) === 'ready' ? '' : '（'+(veinState(o) === 'spent' ? '今天挖完了' : '還沒鬆開')+'）')}))
      ];
    },
    // Marks for the map: one per fishing spot and vein.
    marks() {
      if (!ctx.mg) return [];
      return [...fishingSpots.filter(s => !s.postBoss || ctx.bossDown?.()).map(s => ({key:'life:fish:'+s.zone,kind:'fish',center:[s.x,s.y],name:s.name}))
        ,...ores.map(o => ({key:'life:ore:'+o.id,kind:'ore',center:[o.x,o.y],name:o.site}))];
    },
    use(name) {
      if (!ctx.mg || game || ctx.busy?.()) return false;
      const [,what,id] = name.split(':');
      if (what === 'kit') {
        const next = kits[fishing.kit];
        if (!next) return false;
        if (next.price && !ctx.wallet?.spend(next.price)) return say('Col 不夠，'+next.tier+'級釣具要 '+next.price+' Col'),true;
        if (fishing.kit >= 1) bag.remove(kits[fishing.kit-1].item,1);
        fishing.kit = next.tier; put(keys.fishing,fishing); bag.add(next.item,1); sfx?.play('pickup-common');
        return say(next.tier === 1 ? '澄：「港務處留著一套舊釣具，竿子直、線也新換過。蟹肉餌到繫舟雜貨店買。」'
          : '澄：「'+next.tier+'級的竿子吃得住急拉，線也比較不容易斷。舊的我收回港務處了。」（不能回售）'),true;
      }
      if (what === 'pick') {
        if (mining.pick) return false;
        if (!ctx.wallet?.spend(pickPrice)) return say('Col 不夠，礦鎬要 '+pickPrice+' Col'),true;
        mining.pick = true; put(keys.mining,mining); bag.add('f024_pick',1); sfx?.play('pickup-common');
        return say('岱衡：「鎬頭我剛磨過，敲之前先聽聲。」（礦鎬不能回售）'),true;
      }
      if (what === 'fish') { const s = fishingSpots.find(x => x.zone === id); return s ? cast(s) : false; }
      if (what === 'ore') { const o = ores.find(x => x.id === id); return o ? dig(o) : false; }
      return false;
    },
    // A hit while playing gives up the game.
    update() {
      if (!game) return;
      const hp = ctx.hurt?.() ?? null;
      if (hp !== null && lastHp !== null && hp < lastHp-.01) { close(); say('被打斷了'); }
      lastHp = hp;
    },
    // A teacher repeats the lesson on request; nothing starts after it.
    teach(who) { if (!talk[who] || game || lesson) return false; lesson = {replay:true,who}; sfx?.play('quest-page'); return true; },
    // One of the later chat lines of a teacher: the morning or noon line by the hour (folk-lines bands), otherwise the plain one.
    chat(who, hours) {
      const lines = talk[who]?.lines.filter(l => l.event === 'chat') ?? [], band = Object.keys(bands).find(k => hours >= bands[k][0] && hours < bands[k][1]);
      return (lines.find(l => l.time && l.time === band) ?? lines.find(l => l.info))?.text ?? null;
    },
    chatLines:who => talk[who]?.lines.filter(l => l.event === 'chat').map(({event:_,...l}) => l) ?? [],
    view() {
      if (!lesson) return null;
      const g = talk[lesson.who];
      if (lesson.replay) return {title:g.name+'｜再說一次',text:g.lines.filter(l => l.event === 'first').map(l => '「'+l.text+'」').join('\n'),note:'',chart:false,skip:true,next:'',choices:[{label:'知道了',to:'leave'}]};
      return {title:g.name+'｜第一次動手',text:g.lines.filter(l => l.event === 'first').map(l => '「'+l.text+'」').join('\n'),note:'讀完按「開始」才開始計時，只在第一次出現',chart:false,skip:true,next:'',
        choices:[{label:'開始',to:'go',big:true},{label:'先不了',to:'leave'}]};
    },
    advance:() => (lesson ? (lesson.replay ? skip() : go()) : false),
    choose:to => (lesson ? (to === 'go' && !lesson.replay ? go() : skip()) : false),
    skip,
    close
  };
}
