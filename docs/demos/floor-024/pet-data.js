// The four lost-pet commissions: floors/floor-024/quests/lost-pets.md. Places are in map metres, all numbers provisional.
// `giver` is a key of folk and board-data givers; `home` is where the pet stays after the return. Pets are loaded by file name.
// `when` tells when the commission is on offer: 'any', 'night' (17:00 to 05:00) or 'rain'.
export const reach = 1.6, lureReach = 7, scare = 3.4, chase = 6; // metres; scare is the speed (m/s) above which an approach frightens
export const pets = {
  tuanzi:{title:'船艙裡的小團子',giver:'fisher',file:'./pet_tuanzi.glb',species:'cat',lure:'lure-fish',when:'any',reward:80,at:[-92.7,39.3],home:[-90.4,37.8],
    ask:'早上卸完魚，小貓就不見了，八成鑽進哪條船裡。',done:'又去偷聞魚箱了吧，下次給你留一尾。',
    clues:[{at:[-427,5],text:'繫船柱旁的魚籃翻倒了，地上散著幾條小魚乾。'},{at:[-434,5],text:'濕石上有一串小小的腳印，往舢舨那邊去。'}],
    hides:[[-435,-1],[-430,-5]]},
  maisui:{title:'追鴨子的麵包狗',giver:'baker',file:'./pet_maisui.glb',species:'dog',lure:'lure-meat',when:'any',reward:120,at:[-103.5,38.8],home:[-101.2,37.4],
    ask:'牠看到鴨子就衝出去，一路往長堤那邊跑了。',done:'明天的圓包，第一個給你們兩個。',
    clues:[{at:[-3,40],text:'路上有咬過的麵包屑，還有一串爪印朝西門去。'},{at:[-1.7,135],text:'長堤口傳來遠遠的吠聲。'},{at:[-1.7,175],text:'堤邊泥地上的爪印一路向前。'}],
    hides:[[-1.7,265],[-1.7,290]]},
  yemo:{title:'夜裡的喵聲',giver:'mender',file:'./pet_yemo.glb',species:'cat',lure:'lure-fish',when:'night',reward:90,at:[-435,3.4],home:[-432.8,5.2],
    ask:'天黑了牠還沒回來，你聽聽看哪邊在叫。',done:'原來躲在那兒，難怪我叫不應。',
    clues:[{at:[-110,45],text:'後巷深處傳來細細的喵聲，聽起來在東邊。'},{at:[-95,47],text:'一堆木箱的縫裡有金色的眼睛反光。'}],
    hides:[[-90,48],[-100,49]]},
  xiaoyu:{title:'屋簷下的濕毛球',giver:'flower',file:'./pet_xiaoyu.glb',species:'dog',lure:'lure-meat',when:'rain',reward:100,at:[-98.4,38.9],home:[-96.2,37.5],
    ask:'下雨了，牠怕水，一定躲在哪家屋簷下。',done:'先擦乾，再給你一片肉乾。',
    clues:[{at:[-100,34],text:'路人說：「剛剛有隻黑白的小狗往東邊的屋簷跑了。」'},{at:[-93,33],text:'屋簷下的乾地上有幾個濕腳印，盡頭就在不遠處。'}],
    hides:[[-86,31],[-82,34],[-104,30]]}
};
export const ids = Object.keys(pets);
