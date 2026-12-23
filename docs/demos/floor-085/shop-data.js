// 第 85 層商販資料：依 floors/floor-085/items/shop.md 整理；晨露藥、濃藥、浮麩餌依 sim/economy.md 調價。
export const SHOP_DATA = {
 "id": "vendor",
 "dailyBudget": 9600,
 "reset": "00:00",
 "sell": [
  {
   "id": "f085_vendor_dew",
   "name": "晨露回復藥",
   "category": "藥水",
   "price": 400,
   "stock": 6,
   "description": "分次回復最大生命值的兩成，持續十二秒。"
  },
  {
   "id": "f085_vendor_amber",
   "name": "琥色濃縮藥",
   "category": "藥水",
   "price": 850,
   "stock": 3,
   "description": "分次回復最大生命值的三成半，持續十六秒。"
  },
  {
   "id": "f085_vendor_bran",
   "name": "浮麩餌",
   "category": "釣餌",
   "price": 110,
   "stock": 12,
   "description": "一份供一竿，適合湖面與清流。"
  },
  {
   "id": "f085_vendor_sinker",
   "name": "沉珠麵餌",
   "category": "釣餌",
   "price": 120,
   "stock": 6,
   "description": "一份供一竿，入水後迅速沉到石槽底。"
  },
  {
   "id": "f085_vendor_shears",
   "name": "彎口草剪",
   "category": "採集工具",
   "price": 720,
   "stock": 1,
   "description": "剪莖時彎口能托住細葉。"
  },
  {
   "id": "f085_vendor_spade",
   "name": "分根窄鏟",
   "category": "採集工具",
   "price": 840,
   "stock": 1,
   "description": "沿根鬚兩側翻開濕土，便於挖根。"
  },
  {
   "id": "f085_vendor_pick",
   "name": "短柄探礦鎬",
   "category": "採集工具",
   "price": 1320,
   "stock": 1,
   "description": "在石窟標出的礦脈落鎬。"
  },
  {
   "id": "f085_vendor_meal",
   "name": "石磨粗麥粉",
   "category": "料理食材",
   "price": 120,
   "stock": 8,
   "description": "和水揉成包魚的薄皮。"
  },
  {
   "id": "f085_vendor_salt",
   "name": "岩縫粗鹽",
   "category": "料理食材",
   "price": 60,
   "stock": 10,
   "description": "烤魚前抹在魚皮上。"
  },
  {
   "id": "f085_vendor_oil",
   "name": "烘籽香油",
   "category": "料理食材",
   "price": 150,
   "stock": 6,
   "description": "林道採來的籽榨成，起鍋前淋上一匙。"
  }
 ],
 "buy": [
  {
   "id": "wet_leaf",
   "name": "霧樹人的濕枯葉",
   "category": "掉落物",
   "price": 65
  },
  {
   "id": "moss_core",
   "name": "苔紋木芯",
   "category": "掉落物",
   "price": 155
  },
  {
   "id": "bluebell_knot",
   "name": "藍花根瘤",
   "category": "掉落物",
   "price": 460
  },
  {
   "id": "frenzy_spore",
   "name": "狂熱孢粉",
   "category": "掉落物",
   "price": 70
  },
  {
   "id": "cap_shard",
   "name": "收縮菌傘片",
   "category": "掉落物",
   "price": 160
  },
  {
   "id": "glade_gold",
   "name": "林窗金菇",
   "category": "掉落物",
   "price": 490
  },
  {
   "id": "crab_pincer",
   "name": "鮮蟹細鉗",
   "category": "掉落物",
   "price": 85
  },
  {
   "id": "trough_shell",
   "name": "濕槽甲殼",
   "category": "掉落物",
   "price": 190
  },
  {
   "id": "reflection_pearl",
   "name": "倒影珍珠",
   "category": "掉落物",
   "price": 520
  },
  {
   "id": "trihead_scale",
   "name": "三頭漩渦之鱗",
   "category": "掉落物",
   "price": 650
  },
  {
   "id": "clearflow_crystal",
   "name": "清流結晶",
   "category": "掉落物",
   "price": 1450
  },
  {
   "id": "seal_horn",
   "name": "右頭封印角",
   "category": "掉落物",
   "price": 1750
  },
  {
   "id": "f085_fish_01",
   "name": "花影短鯽",
   "category": "魚獲",
   "price": 145
  },
  {
   "id": "f085_fish_02",
   "name": "雙汀扁鯿",
   "category": "魚獲",
   "price": 240
  },
  {
   "id": "f085_fish_03",
   "name": "碎燈鱗鯉",
   "category": "魚獲",
   "price": 480
  },
  {
   "id": "f085_fish_04",
   "name": "白沫鬚鮈",
   "category": "魚獲",
   "price": 150
  },
  {
   "id": "f085_fish_05",
   "name": "折水青鱒",
   "category": "魚獲",
   "price": 260
  },
  {
   "id": "f085_fish_06",
   "name": "回紋石鰍",
   "category": "魚獲",
   "price": 155
  },
  {
   "id": "f085_fish_07",
   "name": "晶背盲鰷",
   "category": "魚獲",
   "price": 290
  },
  {
   "id": "f085_fish_08",
   "name": "刻槽長鰻",
   "category": "魚獲",
   "price": 780
  },
  {
   "id": "f085_fish_09",
   "name": "鮮蟹",
   "category": "魚獲",
   "price": 180
  },
  {
   "id": "f085_herbs_01",
   "name": "三筆霧莎",
   "category": "草藥",
   "price": 55
  },
  {
   "id": "f085_herbs_02",
   "name": "露匙蘭",
   "category": "草藥",
   "price": 90
  },
  {
   "id": "f085_herbs_03",
   "name": "絨耳根",
   "category": "草藥",
   "price": 100
  },
  {
   "id": "f085_herbs_04",
   "name": "滴墨芹",
   "category": "草藥",
   "price": 85
  },
  {
   "id": "f085_herbs_05",
   "name": "窗格葵",
   "category": "草藥",
   "price": 95
  },
  {
   "id": "f085_herbs_06",
   "name": "脆鈴藤",
   "category": "草藥",
   "price": 80
  },
  {
   "id": "f085_herbs_07",
   "name": "栗刷薯",
   "category": "草藥",
   "price": 110
  },
  {
   "id": "f085_herbs_08",
   "name": "扇縫菊",
   "category": "草藥",
   "price": 105
  },
  {
   "id": "f085_ores_01",
   "name": "淡燈晶砂",
   "category": "礦石",
   "price": 120
  },
  {
   "id": "f085_ores_02",
   "name": "石脊藍鐵",
   "category": "礦石",
   "price": 145
  },
  {
   "id": "f085_ores_03",
   "name": "雙頁雲晶",
   "category": "礦石",
   "price": 235
  },
  {
   "id": "f085_ores_04",
   "name": "迴槽紋銅",
   "category": "礦石",
   "price": 260
  },
  {
   "id": "f085_ores_05",
   "name": "靜潭針晶",
   "category": "礦石",
   "price": 550
  }
 ],
 "lines": [
  {
   "event": "buy",
   "tone": "smile",
   "text": "紙包上畫了小記號，摸黑也能分清哪袋是鹽、哪袋是餌。"
  },
  {
   "event": "sell",
   "tone": "smile",
   "text": "這批貨我收了，秤盤還在晃呢，等我把零頭數給你。"
  },
  {
   "event": "insufficient",
   "tone": "none",
   "text": "還差幾枚錢，先把數量撥少一點，我替你重算。"
  },
  {
   "event": "full",
   "tone": "worry",
   "text": "袋口都繃緊了，先騰個空位，這筆錢我還沒收。"
  },
  {
   "event": "limit",
   "tone": "worry",
   "text": "今天收貨的錢不夠付這一批了，少賣幾件，或明天再帶來吧。"
  },
  {
   "event": "bye",
   "tone": "smile",
   "text": "紙袋怕濕，過迴廊時記得往懷裡收一收。"
  }
 ]
};
