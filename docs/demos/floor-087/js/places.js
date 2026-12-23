// 地點、取景與可查看物件。文字依 floors/floor-087/README.md；座標為 three.js（x 東、y 上、z 南，公尺）。
// MIT（程式）／CC BY-SA 4.0（文字）. ai_assisted: true, human_reviewed: true
const b = (x, y, z = 0) => [x, z, -y];
const face = ([ax, , az], [bx, , bz]) => Math.atan2(-(bx - ax), -(bz - az));
const spot = (id, zh, en, at, look, noteZh, noteEn, pitch = 0) => ({ id, name: { zh, en }, at, yaw: face(at, look), pitch, note: { zh: noteZh, en: noteEn } });

export const PLACES = [
  spot('gate', '銀棲鎮・轉移門', 'Silver Roost · Teleport Gate', b(-57, -687), b(-20, -672), '背風面的石屋與爐火。所有路線從這裡開始。', 'Stone houses on the lee side of a steel plate. Every route starts here.', .04),
  spot('plaza', '銀棲鎮・中央廣場', 'Silver Roost · Plaza', b(-38, -676), b(-10, -655), '市集、鐘塔與八芒折星旗。', 'Market stalls, the bell tower and the folded-star banners.', .08),
  spot('bridge', '石橋・觀景平台', 'Viaduct · Lookout', b(8, -566, 1), b(0, 0), '委託《最遠的屋簷》修復的平台，正對整片折鋼地景。', 'The platform restored in “The Farthest Eave”, facing the whole folded land.', .04),
  spot('plain', '銀蝕平原', 'Silver Erosion Plain', b(-9, -285, 1), b(0, 110), '鋼板接縫、排水槽與風蝕痕指向聖殿。', 'Plate seams, drains and wind scars all point to the sanctum.', .06),
  spot('stairs', '摺鋼聖殿・階前', 'Folded Sanctum · Steps', b(-3, -95, 2), b(0, 110), '折板由支撐與接點承重，不靠魔法懸浮。', 'The petals are carried by struts and joints, not by magic.', .30),
  spot('door', '初折門庭', 'First-Fold Forecourt', b(0, 2, 9), b(0, 60), '迷宮入口。本展示只到門前。', 'The labyrinth entrance. This showcase ends at the door.', .16),
  spot('gallery', '折光長廊', 'Prism Gallery', b(586, -88, 2), b(566, 40), '光影沿廊道折返，指出方向。', 'Folded light runs along the gallery and shows the way.', .02),
  spot('ruins', '天工遺庭', 'Artificer’s Lost Court', b(-578, 149, 2), b(-604, 181), '留有舊時的工藝紀錄。', 'Old craft records remain here.', .08),
  spot('court', '無垢之庭', 'Immaculate Court', b(0, 415, 2), b(0, 480), '守層者「千折之刃・維爾坎」的場地。本展示沒有戰鬥。', 'Arena of the guardian Vulkan, the Thousandfold Blade. No combat in this showcase.', .02),
  spot('rim', '外緣鋼骨', 'Castle Rim', b(-566, -566, 2), b(-660, -560), '護欄外是雲海，頭上是上層樓板的鋼骨。', 'A sea of clouds beyond the rail; the next floor’s trusses above.', .20)
];

// Blender 版 12 個鏡頭中可在網頁重現的構圖（hfov 為水平視角）
const cam = (id, zh, en, p, t, hfov, shift = 0) => ({ id, name: { zh, en }, pos: b(...p), target: b(...t), hfov, shift });
export const VIEWS = [
  cam('01_hero', '主視覺', 'Key view', [40, -742, 15], [-10, -496.2, 15], 42, .035),
  cam('02_town', '銀棲鎮', 'Silver Roost', [-50, -685, 2.4], [-12, -667.5, 6.6], 66),
  cam('03_plain', '銀蝕平原', 'Silver Erosion Plain', [-58, -330, 9.5], [-6, 60, 24], 54),
  cam('04_canyon', '千層斷谷', 'Thousand-Layer Canyon', [52, -452, -4], [12, 60, 4], 52),
  cam('05_gallery', '折光長廊', 'Prism Gallery', [585, -92, 5], [566, 40, 9.5], 62),
  cam('06_ruins', '天工遺庭', 'Lost Court', [-577.5, 148.5, 3.1], [-604, 181, 8.6], 70),
  cam('11_rim', '外緣鋼骨', 'Castle rim', [-742, -322, 16], [-815, 60, 62], 62),
  cam('12_gate', '聖殿大門', 'Sanctum gate', [-20, -128, 4.2], [4, 60, 40], 64)
];

export const THINGS = [
  { id: 'gate', at: b(-64, -687.6, 1), range: 5, name: { zh: '轉移門', en: 'Teleport Gate' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['踏出銀棲鎮的轉移門，爐火的暖光還留在簷下；你腳下的銀白鋼面迎著冷風，在深藍天幕下節節折起，直至成為摺鋼聖殿。', '打開「前往地點」選單，可以直接到其他地方。'],
      en: ['Step out of the gate: the hearth light stays under the eaves, and the silver steel at your feet folds upward in the cold wind until it becomes the sanctum.', 'Open the Places menu to visit somewhere else.'] } },
  { id: 'board', needs: 'board', at: b(-49, -668.5), ry: -.35, range: 3.4, name: { zh: '任務佈告欄', en: 'Quest Board' }, act: { zh: '查看', en: 'Read' },
    text: { zh: ['《折痕之下》：為承脊工坊找回斷谷裡的舊構件。', '《最遠的屋簷》：協助居民修復城外的觀景平台。', '這裡只有告示，任務尚未製作。'],
      en: ['“Beneath the Creases”: recover old parts from the canyon for the Spinebearer Workshop.', '“The Farthest Eave”: help the townsfolk restore the lookout outside the town.', 'These are notices only; the quests are not built yet.'] } },
  { id: 'lookout', at: b(14.2, -560.5, 1.6), range: 6, name: { zh: '最遠的屋簷', en: 'The Farthest Eave' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['城外的觀景平台。從這裡可以回望整片折鋼地景。', '下方是千層斷谷。通往天工遺庭的谷底支路還沒有製作，請從地點選單前往。'],
      en: ['A lookout outside the town, open to the whole folded landscape.', 'Below lies the Thousand-Layer Canyon. The side route along its floor to the Lost Court is not built yet; use the Places menu.'] } },
  { id: 'inscription', at: b(0, 14, 9), range: 7, name: { zh: '門前銘文', en: 'Inscription at the door' }, act: { zh: '閱讀', en: 'Read' },
    text: { zh: ['「鋼鐵並非因永不彎折而堅強，而是因為懂得如何承受力量。」', '門後是承力迴廊與雙脊試煉室，最深處通往無垢之庭。迷宮內部尚未製作，無垢之庭可以從聖殿外側繞過去看。'],
      en: ['“Steel is not strong because it never bends, but because it knows how to bear the load.”', 'Beyond the door lie the Load-Bearing Cloister and the Twin-Ridge Trial, and at the far end the Immaculate Court. The labyrinth inside is not built yet; you can see the court by walking round the outside.'] } },
  { id: 'gallery', at: b(578, -30, 2), range: 9, name: { zh: '折光長廊', en: 'Prism Gallery' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['長廊的光影用來認路，不必等特定時辰才能通過。進到廊內，風聲變弱，腳步聲變得清楚。'], en: ['Light and shadow mark the way at any hour. Inside, the wind drops and footsteps ring clearer.'] } },
  { id: 'ruins', at: b(-597, 172, 2), range: 10, name: { zh: '天工遺庭', en: 'Artificer’s Lost Court' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['工匠的舊作靠厚重鋼材硬撐，反而容易裂；現存的聖殿把力分到不同折面。這裡留下了那段工藝紀錄。'], en: ['Early works relied on sheer thickness and cracked. The sanctum that still stands spreads its load across many folds. The records of that change remain here.'] } },
  { id: 'court', at: b(0, 440, 2), range: 9, name: { zh: '無垢之庭', en: 'Immaculate Court' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['千折之刃・維爾坎守在這裡。它依姿勢改變折面裝甲的朝向，隊伍要辨認前兆，輪替換位，才有窗口攻擊暴露的側面。', '戰鬥尚未製作，這裡只展示場地。'], en: ['Vulkan, the Thousandfold Blade, guards this court. Its armour folds turn with its stance; a party must read the signs and rotate to reach the exposed side.', 'The fight is not built yet. Only the arena is shown.'] } },
  { id: 'rim', at: b(-590, -590, 2), range: 16, name: { zh: '鋼鐵城堡外緣', en: 'Rim of the Steel Castle' }, act: { zh: '查看', en: 'Look at' },
    text: { zh: ['護欄外就是雲海。鉚接立柱撐起第 88 層的底板，遠處的鋼骨由人工天幕遮去。'], en: ['Clouds begin beyond the rail. Riveted columns carry the slab of Floor 88; the artificial sky hides the distant steel.'] } }
];

// 鎮民使用第 24 層公開的低面數模型（CC BY-SA 4.0）；fine：電腦中、高畫質改用的共用模型。維恩、莉雅、艾德里克的專屬造型尚未製作
export const FOLK = [
  { id: 'lia', file: 'folk_matron_low', at: b(-31.5, -668.5), look: b(-45, -684), name: { zh: '莉雅・旅店管理者', en: 'Lia, innkeeper' },
    text: { zh: ['「歡迎來到銀棲鎮。鎮子躲在大鋼板的背風面，出了屋簷風就大了。」', '「補給、修理和前線消息都在這條街上。」'], en: ['“Welcome to Silver Roost. The plate keeps the wind off us; past the eaves it bites.”', '“Supplies, repairs and front-line news are all on this street.”'] } },
  { id: 'veyn', file: 'folk_elder_man_low', fine: { url: '../floor-001/models/npc_blacksmith.glb', scale: 1.042 }, at: b(-22, -681), look: b(-36, -686), name: { zh: '維恩・工匠', en: 'Veyn, artisan' },
    text: { zh: ['「厚重的鋼材硬撐，反而容易裂。聖殿把力分到每一道折面，所以還站著。」', '「對付守衛也一樣：別只打正面，看它何時轉向、哪裡露出空隙。」'], en: ['“Thick steel that only resists will crack. The sanctum shares the load between its folds, so it still stands.”', '“Guardians are the same. Do not just hit the front; watch when it turns and what it leaves open.”'] } },
  { id: 'edric', file: 'folk_guard_low', at: b(1.6, -631), look: b(3, -650), name: { zh: '艾德里克・攻略玩家', en: 'Edric, clearer' },
    text: { zh: ['「過了橋就是銀蝕平原，沿著路走會到聖殿。」', '「鋼板之間有落差，跳得上去。斷谷可別往下跳。」'], en: ['“Cross the bridge and you are on the plain. Follow the road to the sanctum.”', '“The plates sit at different heights, but you can jump them. Not the canyon, though.”'] } },
  { id: 'merchant', file: 'folk_merchant_low', at: b(-41.4, -664.7), look: b(-41, -680), name: { zh: '市集商人', en: 'Market trader' }, text: { zh: ['「看看就好，這裡還沒開始做買賣。」'], en: ['“Just looking? Good. The shop is not open yet.”'] } },
  { id: 'porter', file: 'folk_porter_low', walk: [b(-50, -680), b(-34, -672), b(-25, -675), b(-27, -690), b(-42, -695)], speed: 1.15 },
  { id: 'child', file: 'folk_kid_girl_low', walk: [b(-44, -676), b(-30, -680), b(-28, -692), b(-46, -690)], speed: 1.3 }
];

// 橋面折線（x, 南北, 高），用來判斷所在區域
const D2 = (x, z, X, Y) => Math.hypot(x - X, -z - Y);
export function zoneAt(x, y, z) {
  const n = -z;
  if (y < -5) return 'canyon';
  if (D2(x, z, 0, 470) < 62) return 'court';
  if (D2(x, z, 0, 110) < 152 || (Math.abs(x) < 14 && n > -112 && n < 0)) return 'sanctum';
  if (D2(x, z, -600, 175) < 46) return 'ruins';
  if (n > -110 && n < 92 && Math.abs(x - (590 + (n + 98) * -.1977)) < 13) return 'gallery';
  if (Math.hypot(x, z) > 786) return 'rim';
  if (n > -632 && n < -418 && x > -14 && x < 24) return 'bridge';
  if (x > -206 && x < 26 && n > -802 && n < -588) return 'town';
  return 'plain';
}
export const ZONES = {
  town: { zh: '銀棲鎮', en: 'Silver Roost', surface: 'stone', friction: .55, shelter: .55, edge: .1, music: 'town' },
  bridge: { zh: '千層斷谷・石橋', en: 'Canyon Viaduct', surface: 'stone', friction: .55, shelter: 0, edge: .5, music: 'town' },
  canyon: { zh: '千層斷谷', en: 'Thousand-Layer Canyon', surface: 'metal', friction: .55, shelter: .5, edge: .9, music: 'plain' },
  plain: { zh: '銀蝕平原', en: 'Silver Erosion Plain', surface: 'metal', friction: .55, shelter: 0, edge: .8, music: 'plain' },
  sanctum: { zh: '摺鋼聖殿', en: 'The Folded Sanctum', surface: 'metal', friction: .60, shelter: .35, edge: 1, music: 'plain' },
  gallery: { zh: '折光長廊', en: 'Prism Gallery', surface: 'metal', friction: .60, shelter: .75, edge: .3, music: 'plain' },
  ruins: { zh: '天工遺庭', en: 'Artificer’s Lost Court', surface: 'stone', friction: .55, shelter: .4, edge: .4, music: 'plain' },
  court: { zh: '無垢之庭', en: 'Immaculate Court', surface: 'metal', friction: .60, shelter: .2, edge: .7, music: 'plain' },
  rim: { zh: '鋼鐵城堡外緣', en: 'Castle Rim', surface: 'metal', friction: .55, shelter: 0, edge: 1, music: 'plain' }
};
