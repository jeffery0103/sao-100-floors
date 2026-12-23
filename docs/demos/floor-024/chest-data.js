// Chests of the wilds: floors/floor-024/system-design.md (寶箱開鎖). Places are in map metres, the contents are fixed for each chest.
// `tier` is the lock of the shared puzzles module (createLockpick) (1 to 4 stages). No DOM and no Three.js here.
export const reach = 1.6;
export const chests = {
  'reed-1':{area:'reed',name:'蘆葦淺灘的舊木箱',tier:1,at:[-25,1458],loot:{col:60,items:{gel:2,fin:1}}},
  'reed-2':{area:'reed',name:'蘆葦淺灘的鐵扣箱',tier:2,at:[-30,1454],loot:{col:110,items:{gill:2,pearl:1}}},
  'sunken-1':{area:'sunken',name:'沉沒舊城的木箱',tier:2,at:[1016,1866],loot:{col:120,items:{shell:3,silver:1}}},
  'sunken-2':{area:'sunken',name:'沉沒舊城的銅邊箱',tier:3,at:[1044,1874],loot:{col:200,items:{iron:2,link:1}}},
  'sunken-3':{area:'sunken',name:'沉沒舊城的鎖匠寶箱',tier:4,at:[1046,1850],loot:{col:360,items:{pearl:2,plate:1}}}
};
export const ids = Object.keys(chests);
