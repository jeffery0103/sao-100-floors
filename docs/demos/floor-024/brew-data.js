// 調藥配方，照 floors/floor-024/items/herbs.md 的「代調」表。藥草與葛芸、棠梨尚未實作，所以只有資料與邏輯。
// 成品品質依時機條結果而定；文件沒有規定品質對效果的倍率，下表是暫定值，待層主確認。
export const recipes = {
  potion:{name:'回復藥水',herbs:{'herb-white-seam':2,'herb-ladle-lily':1},fee:60,kind:'heal'},
  potion_strong:{name:'濃縮回復藥水',herbs:{'herb-blue-cup':1,'herb-moon-eye':1},fee:95,kind:'heal'},
  antidote:{name:'解毒藥',herbs:{'herb-white-seam':1,'herb-blue-cup':1},fee:35,kind:'cure'},
  styptic:{name:'止血藥',herbs:{'herb-ladle-lily':1,'herb-knot-sedge':1},fee:30,kind:'cure'},
  limber:{name:'舒筋藥',herbs:{'herb-sail-knotweed':1,'herb-white-seam':1},fee:35,kind:'cure'},
  alert:{name:'醒神藥',herbs:{'herb-moon-eye':1,'herb-blue-cup':1,'herb-knot-sedge':1},fee:65,kind:'cure',night:true},
  strength:{name:'強攻藥',herbs:{'herb-grit-fern':1,'herb-knot-sedge':1,'herb-blue-cup':1},fee:55,kind:'buff'},
  guard:{name:'固守藥',herbs:{'herb-knot-sedge':1,'herb-ladle-lily':1,'herb-grit-fern':1},fee:50,kind:'buff'},
  swift:{name:'輕步藥',herbs:{'herb-sail-knotweed':1,'herb-ladle-lily':1},fee:40,kind:'buff'},
  warm:{name:'抗寒藥',herbs:{'herb-grit-fern':1,'herb-white-seam':1,'herb-sail-knotweed':1},fee:45,kind:'buff',winter:true},
  glow:{name:'夜光藥',herbs:{'herb-moon-eye':1,'herb-sail-knotweed':1,'herb-ladle-lily':1},fee:70,kind:'buff',night:true}
};

export const dailyLimit = 2; // 每人每日，兩位調藥人合計
export const cooldown = {heal:30,cure:15,buff:30}; // 秒
export const power = {perfect:1.2,good:1.1,normal:1,poor:.7}; // 暫定
export const timing = {speed:.8,zone:.1,attempts:1};
