// The player's level and experience, kept in the browser under floor-024:growth. No DOM and no Three.js here.
import { keys } from './store.js';
import { start, top, perLevel, expToNext, hpMax, killExp } from './growth-data.js';

const whole = value => Number.isInteger(value) && value >= 0;

export function createGrowth(store) {
  let level = start, exp = 0, str = 0, agi = 0, warning = '', listeners = [];
  try {
    const data = JSON.parse(store?.getItem(keys.growth) ?? 'null');
    if (data !== null) {
      if (data?.version !== 1 || !whole(data.level) || data.level < 1 || data.level > top || !whole(data.exp) || !whole(data.str) || !whole(data.agi)) throw Error();
      ({level,exp,str,agi} = data);
      exp = Math.min(exp,expToNext(level)-1);
    }
  } catch { warning = '成長紀錄無法讀取，從 Lv.'+start+' 重新開始'; }
  function save() {
    try { store?.setItem(keys.growth,JSON.stringify({version:1,level,exp,str,agi})); }
    catch { warning = '本次成長紀錄未保存'; }
  }
  return {
    get level() { return level; },
    get exp() { return exp; },
    get need() { return level >= top ? 0 : expToNext(level); },
    get str() { return str; },
    get agi() { return agi; },
    get hp() { return hpMax(level); },
    get warning() { return warning; },
    // The experience a kill would give now.
    worth:(foe, last = true) => killExp(level,foe,last),
    // Adds experience. Returns {gained, levels:[new levels], hp:[old max, new max]}; the surplus carries over into the next level.
    add(amount) {
      const before = hpMax(level), levels = [];
      let gained = 0;
      if (level < top && amount > 0) {
        gained = amount;
        exp += amount;
        while (level < top && exp >= expToNext(level)) {
          exp -= expToNext(level);
          level++;
          str += perLevel.str;
          agi += perLevel.agi;
          levels.push(level);
        }
        if (level >= top) exp = 0;
        save();
      }
      return {gained,levels,hp:[before,hpMax(level)]};
    }
  };
}
