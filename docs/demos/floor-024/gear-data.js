import { stats } from './combat-edge.js';
// The equipment of the two workshops: floors/floor-024/items/equipment.md. All numbers are provisional. No DOM and no Three.js here.
// `code` is the item_id without the prefix (f024_s1); hero is who can wear it ('kirito', 'asuna' or both); slot is weapon, armor or trinket.
export const prefix = 'f024_';
export const slots = [['weapon','武器'],['armor','衣甲'],['trinket','飾品']];
const both = ['kirito','asuna'];

export const specs = {
  s1:{name:'岸尺',en:'Quay Rule',slot:'weapon',tier:1,hero:['kirito'],atk:102,def:0,dur:480,kg:1.35,str:76,cap:2,price:620,maker:'岱衡',shop:'smithy',text:'黑岩鋼直刃刻著吃水短線，重心近護手，濕木柄回腕俐落。'},
  s2:{name:'分浪楔',en:'Wake Wedge',slot:'weapon',tier:2,hero:['kirito'],atk:105,def:0,dur:560,kg:1.58,str:84,cap:3,price:1180,maker:'岱衡',shop:'smithy',text:'寬刃中央留一道深槽，重心稍前，落斬沉實而急停費腕。'},
  s3:{name:'斷纜脊',en:'Hawser Ridge',slot:'weapon',tier:3,hero:['kirito'],atk:108,def:0,dur:650,kg:1.74,str:92,cap:4,price:2180,maker:'岱衡',shop:'smithy',text:'銀紋合金包脊延伸至厚劍尖，前重的刀身劃過空氣時低鳴。'},
  r1:{name:'穿葦針',en:'Reed Needle',slot:'weapon',tier:1,hero:['asuna'],atk:102,def:0,dur:420,kg:.78,str:43,cap:2,price:620,maker:'岱衡',shop:'smithy',text:'細長菱刃配半月護指，重心靠腕，拔尖時幾乎沒有拖力。'},
  r2:{name:'縫潮梭',en:'Tide Shuttle',slot:'weapon',tier:2,hero:['asuna'],atk:105,def:0,dur:490,kg:.88,str:47,cap:3,price:1180,maker:'岱衡',shop:'smithy',text:'黑岩鋼護圈繞成梭形，重心落在食指前，連刺回線穩定。'},
  r3:{name:'鷺喙稜',en:'Heron Beak',slot:'weapon',tier:3,hero:['asuna'],atk:108,def:0,dur:570,kg:.96,str:51,cap:4,price:2180,maker:'岱衡',shop:'smithy',text:'銀紋合金尖端削出三稜，略偏前的尖端抵甲時震動清晰。'},
  c1:{name:'短篷衫',en:'Awning Jacket',slot:'armor',tier:1,hero:both,atk:0,def:2,dur:360,kg:1.10,str:35,cap:2,price:360,maker:'芊緒',shop:'tailor',text:'短襬灰布內縫狼毛，重量貼肩，抬臂不扯腰。'},
  c2:{name:'逆槳背心',en:'Oarback Vest',slot:'armor',tier:2,hero:both,atk:0,def:4,dur:460,kg:2.10,str:46,cap:3,price:760,maker:'芊緒',shop:'tailor',text:'藍布胸前疊鋸螯片，重量偏胸，彎腰能聽見細碎碰響。'},
  c3:{name:'閘葉輕甲',en:'Sluice Lamellar',slot:'armor',tier:3,hero:both,atk:0,def:6,dur:580,kg:3.20,str:51,cap:4,price:1380,maker:'芊緒',shop:'tailor',text:'銀邊薄鋼片沿腰側交疊，腰帶承重，轉身稍有牽扯。'},
  a1:{name:'平結腕帶',en:'Reef Knot Cuff',slot:'trinket',tier:1,hero:both,atk:0,def:1,dur:260,kg:.12,str:30,cap:1,price:180,maker:'芊緒',shop:'tailor',text:'麻帶內襯軟毛，扁結貼腕外側，握拳不硌手。'},
  a2:{name:'螺紋肩扣',en:'Whorl Clasp',slot:'trinket',tier:2,hero:both,atk:0,def:2,dur:320,kg:.24,str:40,cap:2,price:390,maker:'芊緒',shop:'tailor',text:'黑岩鋼扣面嵌螺殼，重心貼肩帶，奔跑時不拍鎖骨。'},
  // The first-kill commission: no stock, made only once per save.
  a3:{name:'回聲舷扣',en:'Echo Gunwale Clasp',slot:'trinket',tier:3,hero:both,atk:0,def:2,dur:400,kg:.22,str:40,cap:1,price:0,maker:'芊緒',shop:'tailor',text:'甲片擦痕壓成偏心弧，重量貼近鎖骨，肩帶拉緊時扣舌輕響。',unique:true}
};
export const codes = Object.keys(specs);
export const stocked = code => !specs[code].unique;
export const idOf = code => prefix+code;
export const codeOf = id => id.startsWith(prefix) && specs[id.slice(prefix.length)] ? id.slice(prefix.length) : null;

// Custom orders: the materials of one piece and the fee. Only the fee is paid in Col.
export const orders = {
  s1:{mats:{wood:1,iron:2},fee:480},s2:{mats:{wood:2,iron:4,silver:3},fee:850},s3:{mats:{wood:2,iron:6,silver:5,fang:1},fee:1650},
  r1:{mats:{wood:1,iron:2},fee:480},r2:{mats:{wood:2,iron:4,silver:3},fee:850},r3:{mats:{wood:2,iron:6,silver:5,fang:1},fee:1650},
  c1:{mats:{fur:4,gel:1},fee:270},c2:{mats:{saw:5,fur:4,pin:3},fee:580},c3:{mats:{iron:4,silver:3,fur:6,fang:1},fee:980},
  a1:{mats:{fur:2,gel:1},fee:120},a2:{mats:{shell:3,iron:1,silver:1},fee:270}
};
// The echo clasp: the first kill is proved by the key item, which is shown and kept.
export const echo = {proof:'shard',mats:{iron:1,silver:2},fee:180,options:{gill:'回瀾鰓絲',core:'鐘槌心核'}};

// Repair per point (Col) by slot; a broken piece costs 1.5 times as much.
export const repairRate = {weapon:.4,armor:.3,trinket:.2};
export const brokenFactor = 1.5;

// Enhancing: the target level (1 to 4), the materials of one try, the fee when it works, the chance and the durability a failure costs.
export const levels = [
  {mats:{silver:1},fee:60,chance:1,loss:0},
  {mats:{iron:1,silver:1},fee:110,chance:.85,loss:3},
  {mats:{iron:2,silver:2},fee:180,chance:.7,loss:5},
  {mats:{fang:1,silver:3},fee:260,chance:.55,loss:8}
];
// The three directions: sharp (sword only) is +1 attack index each, dur +10% of the original durability, light -3% of the original weight.
export const directions = {sharp:{name:'鋒利',unit:'攻擊指數 +1'},dur:{name:'耐久',unit:'耐久上限 +10%'},light:{name:'輕量',unit:'重量 −3%'}};
// Aids for +2 to +4 in one direction. One of them takes the place of one silver sand of the try, and is spent whether it works or not.
export const aux = {
  whet:{name:'細齒磨刀石',dir:'sharp',hand:{claw:1,pearl:1,silver:1},press:{claw:1,pearl:1},fee:10,text:'鋒利方向的強化成功率加 5 個百分點'},
  brace:{name:'疊鉚補強片',dir:'dur',hand:{plate:1,saw:2,link:1,gel:1},press:{plate:1,saw:2,gel:1},fee:10,text:'耐久方向的強化失敗時，扣除的耐久減半（向上取整）'},
  liner:{name:'鰭骨輕量襯',dir:'light',hand:{spine:1,fin:1,film:1},press:{spine:1,fin:1},fee:10,text:'輕量方向的強化失敗時，返還實扣湖底銀沙的一半（向上取整）'}
};
export const auxIds = Object.keys(aux);
// The press: calibrated once with a wrench, two chain links and a ratchet.
export const press = {mats:{wrench:1,link:2,ratchet:1}};

// The load: 2 + STR x 0.06 kg over the three worn places; more than 80% of it shortens the roll.
export const baseLoad = 2, perStr = .06, heavy = .8, heavyRoll = .95;
// Strength by level for each hero, from the one STR/AGI formula of combat-edge.js (Kirito 10+2n, Asuna and Yuuki 10+n).
export const strength = (hero, level) => stats(level,hero).str;
export const capacity = (hero, level) => Math.round((baseLoad+strength(hero,level)*perStr)*1e4)/1e4;
export const baseLevel = 38;
export const mostPieces = 30;

// Where the counters are used (map metres). `model.at` is the origin of the shop model, `box` its solid body for walking and the camera.
export const shops = {
  smithy:{name:'回鉚鐵鋪',keeper:'岱衡',center:[-114,30.6],reach:1.8,label:'到回鉚鐵鋪',model:{at:[-113,34.25],stand:[-1.05,-2.5]},box:{at:[-113,34.5],size:[6,5.1,4.4]}},
  tailor:{name:'折帆裁縫舖',keeper:'芊緒',center:[-69,30.6],reach:1.8,label:'到折帆裁縫舖',model:{at:[-70,33.75],stand:[1,-.9]},box:{at:[-70,34.2],size:[4.6,4.9,3.6]}}
};
