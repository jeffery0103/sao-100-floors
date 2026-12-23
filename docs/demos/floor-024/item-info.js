// What the backpack page says about a piece: the name, a line of text and a few facts. Everything comes from the data of the drops and the
// shops, nothing is written twice. No DOM here.
import { items, table } from './drops-data.js';
import { consumables, sells } from './shop-data.js';
import { foes } from './foe-data.js';
import { aux } from './gear-data.js';

const keySection = 'key';
const slots = {common:'一般掉落',rare:'稀有掉落',last:'最後一擊才掉'};
const guardian = {silver:'一般掉落',iron:'一般掉落',gill:'稀有掉落',core:'最後一擊首殺才掉'};
const keyPieces = {shard:'背甲上擦響吊鐘的一片甲片，邊緣留有青銅擦痕。首次擊敗撞鐘背甲時取得。'};
const comma = list => list.join('、');

// The monsters that drop it, and in which slot.
export function sources(id) {
  return [...Object.entries(table).flatMap(([kind,row]) => [...row.common.map(([item]) => [item,'common']),[row.rare[0],'rare'],[row.last[0],'last']]
    .filter(([item]) => item === id).map(([,slot]) => foes[kind].name+'（'+slots[slot]+'）')),...(guardian[id] ? ['撞鐘背甲（'+guardian[id]+'）'] : [])];
}

// `keep` is a keepsake of the story: {title, text, detail}.
export function describe(id, keep) {
  if (keep) return {name:keep.title,section:keySection,text:keep.text+(keep.detail ? '\n'+keep.detail : ''),facts:[['種類','關鍵物品'],['處理','不能使用、賣出或丟棄']]};
  const [name,section] = items[id] ?? [id,'material'];
  if (keyPieces[id]) return {name,section,text:keyPieces[id],facts:[['種類','關鍵物品'],['處理','不能使用、賣出或丟棄']]};
  if (consumables[id]) {
    const c = consumables[id];
    return {name,section,text:c.text,facts:[['種類','消耗品'],['商店價格',c.price+' Col'],['冷卻',c.cooldown ? c.cooldown+' 秒' : '無']]};
  }
  if (aux[id]) return {name,section,text:aux[id].text,facts:[['種類','強化輔料'],['處理','只能用於強化，不能出售']]};
  const from = sources(id);
  return {name,section,text:from.length ? '掉落自：'+comma(from) : '素材',facts:[['種類','素材'],['店家收購',sells[id] ? sells[id]+' Col' : '不收購']]};
}
