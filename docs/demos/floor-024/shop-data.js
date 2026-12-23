// What the two shops and the inn sell and buy: floors/floor-024/items/shop.md. All numbers are provisional. No DOM and no Three.js here.
// Places are in map metres. `cooldown` seconds; `group` shares one cooldown between several pieces.
import { consumables as winterConsumables } from './winter-data.js';
import { consumables as herbConsumables } from './herb-data.js';
import { consumables as toolConsumables } from './tool-data.js';
import { buyBase, fishBase } from './life-data.js';
import { minigames } from './minigame-flag.js';

export const consumables = {
  ...winterConsumables,
  ...herbConsumables,
  ...toolConsumables,
  potion:{name:'回復藥水',price:90,kind:'potion',rate:100,seconds:12,cooldown:30,group:'potion',text:'每秒回復 100 HP，共 1,200 HP，持續 12 秒；兩種藥水共用 30 秒冷卻'},
  'potion-rich':{name:'濃縮回復藥水',price:160,kind:'potion',rate:150,seconds:16,cooldown:30,group:'potion',text:'每秒回復 150 HP，共 2,400 HP，持續 16 秒；兩種藥水共用 30 秒冷卻'},
  bun:{name:'船工鹹卷',price:40,kind:'meal',cooldown:0,text:'一餐乾糧，沒有戰鬥加成'},
  bait:{name:'蟹肉餌',price:15,kind:'bait',cooldown:0,text:minigames ? '到釣點下竿時消耗一份；脫鉤或斷線不退' : '下一次下竿消耗一份；釣魚玩法預留，目前不能使用'},
  'crystal-heal':{name:'中階回復結晶',price:850,kind:'crystal',fraction:.4,cooldown:90,group:'crystal-heal',text:'立即回復 HP 上限的 40%；須出聲下令，會暴露位置；冷卻 90 秒'},
  'crystal-calm':{name:'防麻痺結晶',price:320,kind:'crystal',seconds:60,cooldown:120,group:'crystal-calm',text:'60 秒內預防新發麻痺，已生效的不解除；冷卻 120 秒'},
  'crystal-warp':{name:'轉移結晶',price:600,kind:'crystal',cooldown:60,group:'crystal-warp',text:'返回最近到訪的路石或轉移門；戰鬥中與反轉移區無效，無效時不扣道具；冷卻 60 秒'}
};

// `center` and `reach` make the spot where the counter is used. Opening hours are game hours; null is all day.
export const stores = {
  merchant:{name:'旅行商人',hours:[6,22],center:[-84.9,36.6],reach:1.6,label:'和旅行商人交易',
    stock:{potion:4,'potion-rich':3,'crystal-heal':1,'crystal-calm':2,'crystal-warp':1,'lure-fish':10,'lure-meat':10}},
  grocer:{name:'繫舟雜貨店',hours:null,center:[-121.55,2.3],reach:1.6,label:'到繫舟雜貨店交易',
    stock:{potion:6,'potion-rich':2,bun:8,bait:12,lockpick:6,unlocker:3}}
};
export const inn = {name:'門前客棧',center:[-29.2,13.2],reach:2.2,label:'到客棧櫃台住宿',price:350};

// Each shop has its own budget a day (Col), and pays half of the base price, rounded down.
export const budget = 600;
// Monster materials and herbs: buyback-prices.md; the fish at twice their price per fish (only sold once they can be caught).
export const base = {...buyBase,...fishBase};
export const sells = Object.fromEntries(Object.entries(base).map(([id,price]) => [id,Math.floor(price/2)]));
