// Lockpicks, unlock tools and the lures for lost pets: floors/floor-024/items/shop.md (撬鎖工具、開鎖工具) and quests/lost-pets.md (小魚乾、肉乾).
// None of them is bought back. No DOM and no Three.js here.
export const lockpickWear = 5; // wear points of one lockpick set; a miss costs one

export const items = {
  lockpick:['撬鎖工具','consumable'],unlocker:['開鎖工具','consumable'],
  'lure-fish':['小魚乾','consumable'],'lure-meat':['肉乾','consumable']
};
export const consumables = {
  lockpick:{name:'撬鎖工具',price:40,kind:'tool',cooldown:0,text:'寶箱撬鎖用，一套有 '+lockpickWear+' 點耐久，失敗一次磨損 1 點；不能回賣'},
  unlocker:{name:'開鎖工具',price:120,kind:'tool',cooldown:0,text:'寶箱開鎖用，一件直接打開任何等級的寶箱；不能回賣'},
  'lure-fish':{name:'小魚乾',price:5,kind:'lure',cooldown:0,text:'走失的貓會自己靠過來，不必再慢慢接近'},
  'lure-meat':{name:'肉乾',price:5,kind:'lure',cooldown:0,text:'走失的狗會自己靠過來，不必再慢慢接近'}
};
