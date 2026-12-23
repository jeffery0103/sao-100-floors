// 調藥邏輯：備好藥草與工錢 → 時機條決定品質 → 扣料給成品。藥草背包、錢與日期由呼叫端注入，這裡沒有 DOM。
import { createTimingBar } from '../../shared/puzzles/puzzles.js';
import { dailyLimit, power, recipes, timing } from './brew-data.js';

const nightNow = hours => hours >= 18 || hours < 5;

export function createBrewing({has, take, give, giveBack = () => {}, fail = () => {}, pay, wallet, day, hours = () => 12, winter = () => false, discount = () => 0, saved = {}, save = () => {}}) {
  const done = {day:saved.day ?? null,count:saved.count ?? 0};
  const left = () => (done.day === day() ? dailyLimit-done.count : dailyLimit);
  const fee = id => Math.max(0,recipes[id].fee-discount(id));
  const lacking = id => Object.entries(recipes[id].herbs).filter(([herb,n]) => has(herb) < n).map(([herb]) => herb);

  function why(id) {
    const r = recipes[id];
    if (!r) return 'unknown_recipe';
    if (left() <= 0) return 'daily_limit';
    if (r.night && !nightNow(hours())) return 'night_only';
    if (r.winter && !winter()) return 'winter_only';
    if (lacking(id).length) return 'missing_herbs';
    if (wallet() < fee(id)) return 'no_col';
    return null;
  }

  return {
    left,why,lacking,fee,
    // The bar starts now; `input()` on it decides the quality and `finish` settles the brew.
    start(id, inject = {}) {
      const reason = why(id);
      if (reason) return {ok:false,reason};
      return {ok:true,id,bar:createTimingBar({...timing,...inject})};
    },
    // With the shared minigame (minigames-data.md「代調結算」): the herbs and the fee are taken when the brew starts, once.
    // `settle(ticket, result)`: success gives the bottle, fail the failure piece (both count towards the daily limit, nothing back),
    // aborted gives every herb back and keeps the fee. A ticket settles only once.
    begin(id) {
      const reason = why(id);
      if (reason) return {ok:false,reason};
      const taken = {...recipes[id].herbs}, paid = fee(id);
      for (const [herb,n] of Object.entries(taken)) take(herb,n);
      pay(paid);
      return {ok:true,id,taken,paid,open:true};
    },
    settle(ticket, result) {
      if (!ticket?.open) return {ok:false,reason:'settled'};
      ticket.open = false;
      const status = result?.status;
      if (status === 'aborted' || status === 'playing' || !status) {
        for (const [herb,n] of Object.entries(ticket.taken)) giveBack(herb,n);
        return {ok:true,id:ticket.id,status:'aborted',left:left()};
      }
      if (done.day !== day()) { done.day = day(); done.count = 0; }
      done.count += 1;
      save({...done});
      if (status === 'fail') { fail(ticket.id); return {ok:true,id:ticket.id,status:'fail',left:left()}; }
      const quality = power[result.quality] ? result.quality : 'normal';
      give(ticket.id,{quality,power:power[quality]});
      return {ok:true,id:ticket.id,status:'success',quality,power:power[quality],left:left()};
    },
    finish(brew) {
      const {id,bar} = brew, reason = why(id);
      if (reason) return {ok:false,reason};
      if (bar.state.status === 'playing') return {ok:false,reason:'not_stopped'};
      const quality = bar.quality(), r = recipes[id];
      for (const [herb,n] of Object.entries(r.herbs)) take(herb,n);
      pay(fee(id));
      if (done.day !== day()) { done.day = day(); done.count = 0; }
      done.count += 1;
      save({...done});
      give(id,{quality,power:power[quality]});
      return {ok:true,id,quality,power:power[quality],left:left()};
    }
  };
}
