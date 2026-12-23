// Using what the player carries: potions that heal step by step, crystals that act at once, a meal. Cooldowns and healing run on game time.
// No DOM and no Three.js here.
import { consumables } from './shop-data.js';
import { cures } from './status.js';

// What the quick bar offers, in order. The others are used from the backpack page.
export const quick = ['potion','crystal-heal','potion-rich'];

// `ctx`: bag, vitals, say(text), sfx, warp() -> '' when the trip started, else the reason it cannot, slots() -> the ids on the quick bar.
export function createItems(ctx) {
  const {bag,vitals} = ctx, cool = {}, heals = [], slots = () => ctx.slots?.() ?? quick;
  let calm = 0;
  const say = text => ctx.say?.(text);
  const left = id => cool[consumables[id]?.group ?? id] ?? 0;
  function refuse(text) { say(text); ctx.sfx?.play('inventory-full'); return {ok:false,text}; }
  function done(id, text) {
    bag.remove(id);
    ctx.spent?.(id);
    const c = consumables[id];
    if (c.group) cool[c.group] = c.cooldown;
    say(text);
    return {ok:true,text};
  }
  return {
    get calm() { return calm; },
    left,
    get healing() { return heals.length > 0; },
    // Returns {ok, text}; nothing is spent unless ok.
    // 'potion' alone means the plain one, or the strong one when no plain one is left.
    use(id) {
      if (id === 'potion' && !bag.count(id) && bag.count('potion-rich')) id = 'potion-rich';
      const c = consumables[id];
      if (!c || !bag.count(id)) return refuse('背包裡沒有這個物品');
      if (vitals.now <= 0) return refuse('倒下時無法使用物品');
      if (left(id) > 0) return refuse(c.name+'還在冷卻（'+Math.ceil(left(id))+' 秒）');
      if (c.kind === 'cure') {
        if (!ctx.ailing?.(c.cures)) return refuse('身上沒有'+c.name+'能解的異常，沒有消耗');
        ctx.cure?.(c.cures);
        if (c.immune) calm = Math.max(calm,c.immune);
        ctx.sfx?.play('xp-gain');
        return done(id,'使用'+c.name+'，'+c.text.split('；')[0]);
      }
      if (c.kind === 'buff') {
        if (c.winter && !ctx.winter?.()) return refuse(c.name+'只在冬季活動期間有效，沒有消耗');
        if (c.night && !ctx.night?.()) return refuse(c.name+'只在夜間有效，沒有消耗');
        const power = ctx.power?.(id) ?? 1;
        if (!ctx.buff?.(c.buff,c.pct ? c.pct*power : 1,Math.round(c.seconds*(c.pct ? 1 : power)))) return refuse('已有更強的同類效果，'+c.name+'沒有消耗');
        ctx.sfx?.play('xp-gain');
        return done(id,'使用'+c.name+'，'+c.text.split('；')[0]);
      }
      if (c.kind === 'tool') return refuse(c.name+'要在寶箱前使用，這裡不能用');
      if (c.kind === 'lure') return refuse(c.name+'要在走失的寵物附近使用，這裡不能用');
      if (c.kind === 'bait') return refuse(c.name+(ctx.games?.() ? '要到釣點下竿時使用' : '要留給釣魚，目前不能使用'));
      if (c.kind === 'soup') { ctx.warm?.(c.seconds); ctx.sfx?.play('pickup-common'); return done(id,'喝了'+c.name+'，身子暖了，寒霧退到畫面邊緣'); }
      if (c.kind === 'meal') { ctx.sfx?.play('pickup-common'); return done(id,'吃了'+c.name+'，肚子暖了'); }
      if ((c.kind === 'potion' || id === 'crystal-heal') && vitals.now >= vitals.max) return refuse('HP 已滿，不需要使用'+c.name);
      if (c.kind === 'potion') {
        heals.push({rate:c.rate*(ctx.power?.(id) ?? 1),left:c.seconds});
        ctx.sfx?.play('pickup-common');
        return done(id,'使用'+c.name+'，開始回復');
      }
      if (id === 'crystal-heal') {
        const before = vitals.now;
        vitals.heal(Math.round(vitals.max*c.fraction));
        ctx.sfx?.play('xp-gain');
        ctx.cure?.(cures['crystal-heal']);
        return done(id,'「治療！」'+c.name+'回復 '+(vitals.now-before)+' HP');
      }
      if (id === 'crystal-calm') {
        calm = c.seconds;
        ctx.sfx?.play('xp-gain');
        return done(id,'「麻痺防護！」'+c.seconds+' 秒內不會新發麻痺');
      }
      if (id === 'crystal-warp') {
        const why = ctx.warp?.() ?? '這裡無法傳送';
        if (why) return refuse(why+'，轉移結晶沒有消耗');
        return done(id,'「轉移！」回到最近的路石');
      }
      return refuse('這個物品不能使用');
    },
    // Quick bar: the pieces in hand that fit it, with what is left of their cooldown.
    bar:() => slots().map((id,i) => ({id,slot:i+1,name:consumables[id].name,count:bag.count(id),left:Math.ceil(left(id))})).filter(q => q.count),
    // The piece on a quick bar slot (1, 2, 3), for the keys.
    slotItem:n => slots()[n-1] ?? null,
    update(dt) {
      for (const group of Object.keys(cool)) if ((cool[group] -= dt) <= 0) delete cool[group];
      for (let i = heals.length-1; i >= 0; i--) {
        const h = heals[i], step = Math.min(dt,h.left);
        vitals.heal(h.rate*step);
        if ((h.left -= step) <= 0) heals.splice(i,1);
      }
      calm = Math.max(0,calm-dt);
    },
    // A fall or a night's sleep ends what was running.
    clear() { heals.length = 0; }
  };
}
