/**
 * 第 90 層《蒼穹迴廊（Floor 090: Celestial Corridor）》
 * 引擎無關純資料單一真相來源（Engine-Agnostic World Schema & Metrics — Blockout Pass 2）
 *
 * 座標轉換契約（嚴格 1:1 對齊 floors/floor-090/map.yaml 與 glTF 2.0 右手公尺標準）：
 *   Three.js X =  map.x       （向東 +X，向西 -X，單位：公尺）
 *   Three.js Y =  map.floor_z （向上 +Y，基準底板頂面 = 0m）
 *   Three.js Z = -map.y       （向北 -Z，向南 +Z）
 */

export const FLOOR_META = {
  floor: 90,
  id: 'floor-090-celestial-corridor',
  nameZh: '第 90 層：蒼穹迴廊',
  nameEn: 'Floor 90: Celestial Corridor',
  subtitleZh: '人間煙火的最後一站 · 遮天冷白鋼巨鐘與八十九層雲海城郭之上',
  keeperId: 'TOMMYKM',
  keeperTitle: '蒼穹守燈人',
  makerMark: 'T·KM',
  pressureKpa: 68.2,
  boilingPointC: 89.2,
  pendulumPeriodS: 12.0,
  pendulumFreqHz: 38.0
};

export const PALETTE = {
  weatheredMarble: 0xece8df,
  coldSteelDark: 0x2d3542,
  coldSteelSilver: 0xc8d4e0,
  starfireAmber: 0xf0a854,
  stratosphereIndigo: 0x16233b,
  patinaBronze: 0x7b8e7e,
  hearthBrass: 0xb88b4a,
  frostIceBlue: 0xa8cce0,

  // AAA 四階語義灰盒色板
  clayStone: 0xddd9d0,
  clayMonument: 0xeae6dd,
  clayColdSteel: 0x3b4554,
  claySteelAccent: 0x92a1b2,
  clayTraversal: 0x646a74,
  clayTerrainSnow: 0xd2dae3,
  clayTerrainRock: 0x4e5663,
  clayWarmCore: 0xf0a854,
  wireStone: 0x7b808a,
  wireSteel: 0xaab8c8
};

export const METRICS = {
  discDiameterM: 1550.0,
  discRadiusM: 775.0,
  slabThicknessM: 35.0,
  slabBottomYM: -35.0,
  // 艾恩葛朗特正圓錐上層自然收窄之 100% 完整無缺口第 91 層圓形承重底盤（北緣自然退至 Z=-508m 使正北劍塚直通星海，零披薩缺口！）
  floor91RadiusM: 626.0,
  floor91CenterZM: 118.0,
  floor91TrussBottomYM: 314.0,
  floor91CeilingYM: 322.0,
  skyDomeRadiusM: 2800.0,

  playerHeightM: 1.74,
  eyeHeightM: 1.58,
  capsuleRadiusM: 0.38,
  maxStepUpM: 0.48,
  doorWidthM: 1.5,
  doorHeightM: 2.4,
  minAlleyWidthM: 3.6,
  minMainRoadWidthM: 4.8,
  bossArenaDiameterM: 96.0,
  bossArenaWallHeightM: 12.0,
  bossHeightM: 5.8
};

export function mapToWorld(mx, my, floorZ = 0) {
  return { x: mx, y: floorZ, z: -my };
}

export function worldToMap(wx, wy, wz) {
  return { x: wx, y: -wz, floor_z: wy };
}

export const TIME_PHASES = {
  evening: {
    id: 'evening',
    nameZh: '寒夜萬燈映霜期',
    pipelineMood: 'dusk',
    tempC: -12.5,
    // 高山寒冬藍調暮夜（Alpine Winter Blue Hour）：低仰角清冷銀藍斜暮光 × 深靛藍雪影 × 濃郁琥珀屋簷洗牆
    sunDir: [-0.64, 0.34, 0.69],
    sunColor: 0xb2ccff,
    sunIntensity: 1.28,
    hemiSky: 0x335596,
    hemiGround: 0x3c2922,
    hemiIntensity: 0.76,
    skyZenith: 0x070e22,
    skyHorizon: 0x1d315c,
    skyGlow: 0x744c58,
    fogColor: 0x162647,
    fogDensity: 0.00074,
    auroraStrength: 0.52,
    lanternGlow: 1.92,
    cloudLight: 0x86a0cc,
    cloudShadow: 0x1c2a46
  },
  night: {
    id: 'night',
    nameZh: '平流層星海極光',
    pipelineMood: 'afternoon',
    tempC: -16.5,
    sunDir: [-0.35, 0.54, -0.76],
    sunColor: 0x9abbe8,
    sunIntensity: 1.24,
    hemiSky: 0x2f4d86,
    hemiGround: 0x221e24,
    hemiIntensity: 0.86,
    skyZenith: 0x070e20,
    skyHorizon: 0x1a2e54,
    skyGlow: 0x2b5076,
    fogColor: 0x13203a,
    fogDensity: 0.00038,
    auroraStrength: 1.0,
    lanternGlow: 1.48,
    cloudLight: 0x5c76a4,
    cloudShadow: 0x18243c
  },
  morning: {
    id: 'morning',
    nameZh: '晨曦穿齒期',
    pipelineMood: 'dawn',
    tempC: -9.0,
    sunDir: [0.68, 0.28, 0.68],
    sunColor: 0xffd8b2,
    sunIntensity: 2.08,
    hemiSky: 0x8099c2,
    hemiGround: 0x3d3c46,
    hemiIntensity: 1.05,
    skyZenith: 0x1c3158,
    skyHorizon: 0x968183,
    skyGlow: 0xd9a082,
    fogColor: 0x464f66,
    fogDensity: 0.00024,
    auroraStrength: 0.12,
    lanternGlow: 0.55,
    cloudLight: 0xcab8be,
    cloudShadow: 0x525a73
  },
  noon: {
    id: 'noon',
    nameZh: '平流層清光期',
    pipelineMood: 'afternoon',
    tempC: -6.0,
    sunDir: [-0.42, 0.76, 0.50],
    sunColor: 0xf4f7ff,
    sunIntensity: 2.45,
    hemiSky: 0x9dbbe6,
    hemiGround: 0x4e5562,
    hemiIntensity: 1.18,
    skyZenith: 0x1a386b,
    skyHorizon: 0x7696c0,
    skyGlow: 0xa4c0e2,
    fogColor: 0x5b7396,
    fogDensity: 0.00019,
    auroraStrength: 0.0,
    lanternGlow: 0.2,
    cloudLight: 0xdbe5f2,
    cloudShadow: 0x7386a3
  }
};

export const SUB_ZONES = [
  {
    id: 'lampwatch-bastion',
    nameZh: '守燈廊・層疊立體千人山城',
    safeZone: true,
    tempOffsetC: 14.0,
    windFactor: 0.16,
    friction: 0.78,
    centerMap: { x: -10, y: -535 },
    radiusM: 265
  },
  {
    id: 'lantern-rim-overlook',
    nameZh: '白大理石燈火觀景長廊',
    safeZone: true,
    tempOffsetC: 4.0,
    windFactor: 0.62,
    friction: 0.66,
    centerMap: { x: 0, y: -775 },
    radiusM: 65
  },
  {
    id: 'sky-winch-supply-depot',
    nameZh: '蒼穹外懸物資匯集站（西南 250°）',
    safeZone: true,
    tempOffsetC: 1.0,
    windFactor: 0.92,
    friction: 0.60,
    centerMap: { x: -736, y: -268 },
    radiusM: 95
  },
  {
    id: 'meteoric-quarry-east',
    nameZh: '天穹隕鐵露天礦場 & 深谷礦索中途驛',
    safeZone: false,
    tempOffsetC: -1.0,
    windFactor: 0.85,
    friction: 0.68,
    centerMap: { x: 520, y: -420 },
    radiusM: 95
  },
  {
    id: 'starlight-blade-cairn',
    nameZh: '無頂星海圓形劍塚（反轉移封門）',
    safeZone: false,
    antiCrystal: true,
    tempOffsetC: -3.5,
    windFactor: 0.75,
    friction: 0.64,
    centerMap: { x: 0, y: 505 },
    radiusM: 56
  },
  {
    id: 'counterweight-cable-gorge',
    nameZh: '冰霧配重裂谷（東側 -10m 封底深谷）',
    safeZone: false,
    tempOffsetC: -2.0,
    windFactor: 0.96,
    friction: 0.60,
    centerMap: { x: 385, y: -180 },
    radiusM: 235
  },
  {
    id: 'frost-arch-barrens',
    nameZh: '覆霜斷拱荒原（西側留白荒原）',
    safeZone: false,
    tempOffsetC: -1.5,
    windFactor: 0.86,
    friction: 0.64,
    centerMap: { x: -435, y: 20 },
    radiusM: 245
  },
  {
    id: 'nameless-crucible',
    nameZh: '九十層・無銘試劍原',
    safeZone: false,
    tempOffsetC: -2.0,
    windFactor: 0.82,
    friction: 0.64,
    centerMap: { x: 0, y: 120 },
    radiusM: 280
  }
];

/**
 * 守燈廊 3 大廣場 + 星火露天小廣場（100% 對齊圖 7 標註範圍）
 */
export const TOWN_PLAZAS = [
  { id: 'teleport-gate-plaza', nameZh: '廣場1 轉移門星環大廣場 (0m)', mapX: 0, mapY: -686, floorZ: 2.0, radiusM: 42.0 },
  { id: 'west-market-plaza', nameZh: '廣場2 西門物資自由市集廣場 (+6m)', mapX: -192, mapY: -582, floorZ: 6.5, radiusM: 45.0 },
  { id: 'north-oath-plaza', nameZh: '廣場3 北門出征誓師大廣場 (+22m)', mapX: 0, mapY: -355, floorZ: 22.0, radiusM: 50.0 },
  { id: 'starfire-courtyard', nameZh: '庭院 星火暖燈露天小廣場', mapX: 56, mapY: -632, floorZ: 6.0, radiusM: 22.0 }
];

/**
 * 守燈廊核心與特色地標槽位表（依圖 7 方位排布並將標記地標放大 2x，託付迴廊與觀景台依圖 4/8/9 重構）
 */
export const HERO_LANDMARK_SLOTS = [
  {
    id: 'keepers-vestibule',
    nameZh: '守燈人託付迴廊（貼齊南懸崖邊緣之弧形家書拱廊）',
    category: 'corridor_arc',
    mapPos: { x: 0, y: -764, floorZ: 2.2 },
    size: [224.0, 11.5, 22.0],
    rotY: 0,
    enterable: true,
    glbUrl: null
  },
  {
    id: 'lantern-rim-overlook',
    nameZh: '正南外懸 45m・白大理石燈火觀景長廊（貼崖半圓外懸台）',
    category: 'hero_overlook',
    mapPos: { x: 0, y: -774, floorZ: 2.2 },
    size: [86.0, 9.5, 46.0],
    rotY: 0,
    enterable: true,
    glbUrl: null
  },
  {
    id: 'starfire-tavern-inn',
    nameZh: '主1 星火大酒館 & 十夜亭（2x 玻璃穹頂暖廳＋高壓湯爐）',
    category: 'hero_interior',
    mapPos: { x: 58.56, y: -571.1, floorZ: 9.87 },
    size: [64.0, 24.0, 42.0],
    rotY: 0.3975,
    enterable: true,
    glbUrl: null
  },
  {
    id: 'vanguard-conclave-hall',
    nameZh: '主2 公會聯合前哨總部（2x 聯席議事大殿 & 3D 沙盤）',
    category: 'hero',
    mapPos: { x: -17.13, y: -443.79, floorZ: 18.24 },
    size: [62.0, 21.0, 40.0],
    rotY: 1.5475,
    enterable: true,
    glbUrl: null
  },
  {
    id: 'whitesteel-foundry',
    nameZh: '主3 白鋼鑄鐘坊大鍛廳（2x 開放三連拱廊 & T·KM 校準台）',
    category: 'hero_open',
    mapPos: { x: 168, y: -540, floorZ: 13.18 },
    size: [48.0, 16.5, 38.0],
    rotY: -1.5708,
    enterable: true,
    glbUrl: null
  },
  {
    id: 'cloudsail-terminal',
    nameZh: '主4 雲帆商會大倉棧（2x 承接 250° 運補物資）',
    category: 'landmark',
    mapPos: { x: -150.96, y: -487.27, floorZ: 12.49 },
    size: [48.0, 15.5, 34.0],
    rotY: 0.0611,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'cloudmist-bathhouse',
    nameZh: '新5 雲霧暖湯大浴場（2x 蒸汽圓頂石館）',
    category: 'hero',
    mapPos: { x: -94, y: -536.44, floorZ: 11.29 },
    size: [44.0, 19.5, 38.0],
    rotY: -0.3797,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'high-pressure-bakery',
    nameZh: '新6 89 層高壓麵包坊 & 熱飲亭（2x）',
    category: 'landmark',
    mapPos: { x: 69.82, y: -682, floorZ: 4.13 },
    size: [32.0, 13.5, 24.0],
    rotY: -1.95,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'barometric-clocktower',
    nameZh: '新7 氣壓報時鐘樓（全城方向燈塔）',
    category: 'hero',
    mapPos: { x: 0, y: -528, floorZ: 12.5 },
    size: [17.0, 34.0, 17.0],
    rotY: -1.2188,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'skybridge-teahouse',
    nameZh: '新8 天橋提燈茶座 & 磨刀攤（2x 雙橋交匯）',
    category: 'landmark',
    mapPos: { x: -67.62, y: -613.7, floorZ: 7.34 },
    size: [30.0, 14.5, 24.0],
    rotY: -0.0686,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'recruitment-board-wall',
    nameZh: '新9 千人公會招募公告牆（2x）',
    category: 'landmark',
    mapPos: { x: -202, y: -524.21, floorZ: 9.39 },
    size: [36.0, 12.0, 16.0],
    rotY: 0.8514,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'starlight-greenhouse',
    nameZh: '新10 溫室微光花房（2x）',
    category: 'landmark_glass',
    mapPos: { x: -85.34, y: -688, floorZ: 4.67 },
    size: [32.0, 13.0, 22.0],
    rotY: -0.0821,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'outfitters-row',
    nameZh: '新11 防滑齒靴與耐寒大衣老街（2x）',
    category: 'landmark',
    mapPos: { x: 130.47, y: -638.61, floorZ: 7.77 },
    size: [38.0, 14.0, 22.0],
    rotY: 0.9896,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'north-apothecary-tavern',
    nameZh: '新12 北門急救藥鋪 & 壯行酒亭（2x）',
    category: 'landmark',
    mapPos: { x: -112.42, y: -395.47, floorZ: 19.38 },
    size: [36.0, 14.5, 24.0],
    rotY: 0.7938,
    enterable: false,
    glbUrl: null
  },
  {
    id: 'north-apothecary-gate',
    nameZh: '星樞北門雙塔防風城門樓',
    category: 'gatehouse',
    mapPos: { x: 0, y: -302, floorZ: 22.0 },
    size: [52.0, 18.5, 18.0],
    rotY: 0,
    enterable: true,
    glbUrl: null
  }
];

/** 城外奇觀（圖 6 放大轉向 250° 物資站、圖 2 東南紅圈露天礦場）、共鳴門與正北 Ø96m Boss 劍塚槽位 */
export const OUTSKIRTS_AND_BOSS_SLOTS = [
  {
    id: 'sky-winch-supply-depot',
    nameZh: '蒼穹外懸物資匯集站（250° 城外懸崖三巨臂）',
    mapPos: { x: -698.55, y: -252.45, floorZ: 35.98 },
    size: [96.0, 32.0, 56.0],
    rotY: -1.2216,
    glbUrl: null
  },
  {
    id: 'meteoric-iron-quarry',
    nameZh: '天穹隕鐵露天礦場 & 深谷礦索終點站（東南高崖礦區）',
    mapPos: { x: 543.9, y: -420, floorZ: 55.6 },
    size: [118.0, 22.0, 108.0],
    rotY: -0.1435,
    glbUrl: null
  },
  {
    id: 'gorge-cable-waystation',
    nameZh: '微地標 #2：東崖《深谷礦索中途驛》（隕鐵交貨＆熱湯線終點）',
    mapPos: { x: 382, y: -460, floorZ: 53.5 },
    size: [34.0, 11.5, 28.0],
    rotY: 0.38,
    glbUrl: null
  },
  {
    id: 'pulley-shaft-east',
    nameZh: '東谷深淵《東側主滑輪配重井》(-22m 巨鐘物理配重樞紐)',
    mapPos: { x: 438, y: -95, floorZ: -23.5 },
    size: [26.0, 22.0, 26.0],
    rotY: -0.45,
    glbUrl: null
  },
  {
    id: 'windbreak-arch-camp',
    nameZh: '微地標 #1：西郊《斷拱守風營》（8人前哨駐營：雙跨斷拱＋7帳棚＆大篝火吊鍋）',
    mapPos: { x: -390, y: -110, floorZ: 17.5 },
    size: [64.0, 24.0, 54.0],
    rotY: 0.48,
    glbUrl: null
  },
  {
    id: 'shattered-astrolabe-west',
    nameZh: '西荒原古遺址《破碎星象石環廣場 & 折斷日晷巨針》',
    mapPos: { x: -425, y: 125, floorZ: 27.5 },
    size: [52.0, 16.0, 52.0],
    rotY: 0.22,
    glbUrl: null
  },
  {
    id: 'fallen-clockgear-northeast',
    nameZh: '東北荒原《上古墜落斷裂巨齒輪殘骸》',
    mapPos: { x: 245, y: 195, floorZ: 32.0 },
    size: [48.0, 25.0, 32.0],
    rotY: -0.58,
    glbUrl: null
  },
  {
    id: 'crystal-seam-west',
    nameZh: '西荒原《星海共振晶簇裂隙露頭》（覆霜冷石鋼格柵地縫）',
    mapPos: { x: -565, y: 65, floorZ: 17.5 },
    size: [36.0, 10.5, 28.0],
    rotY: -0.35,
    glbUrl: null
  },
  {
    id: 'last-camp-before-blade',
    nameZh: '微地標 #3：Boss 門前《劍前最後孤營》',
    mapPos: { x: -16, y: 380, floorZ: 22.0 },
    size: [16.0, 6.8, 16.0],
    rotY: 0.25,
    glbUrl: null
  },
  {
    id: 'resonance-gate-1',
    nameZh: '第一劍技共鳴門（14m 斬擊衝量鎖）',
    mapPos: { x: 0, y: -15, floorZ: 18.0 },
    size: [24.0, 14.0, 6.0],
    rotY: 0,
    glbUrl: null
  },
  {
    id: 'resonance-gate-2',
    nameZh: '第二劍技共鳴門（14m 突刺衝量鎖）',
    mapPos: { x: 0, y: 85, floorZ: 18.0 },
    size: [24.0, 14.0, 6.0],
    rotY: 0,
    glbUrl: null
  },
  {
    id: 'resonance-gate-3',
    nameZh: '第三劍技共鳴門（14m 打擊重破鎖）',
    mapPos: { x: 0, y: 185, floorZ: 18.5 },
    size: [24.0, 14.0, 6.0],
    rotY: 0,
    glbUrl: null
  },
  {
    id: 'resonance-gate-4',
    nameZh: '第四劍技共鳴門（14m Switch 連擊終鎖）',
    mapPos: { x: 0, y: 330, floorZ: 20.5 },
    size: [26.0, 14.0, 6.5],
    rotY: 0,
    glbUrl: null
  },
  {
    id: 'starlight-blade-cairn',
    nameZh: '正北 Ø96m《無頂星海圓形劍塚》（12m 平頂環牆）',
    mapPos: { x: 0, y: 505, floorZ: 24.0 },
    size: [96.0, 12.0, 96.0],
    rotY: 0,
    glbUrl: null
  },
  {
    id: 'boss-hundred-blade-pilgrim',
    nameZh: '守層 Boss《萬劍之樞・白鋼巡禮者》(5.8m)',
    mapPos: { x: 0, y: 512, floorZ: 24.0 },
    size: [2.4, 5.8, 2.0],
    rotY: 0,
    glbUrl: null
  }
];

export const CONCEPT_CAMERA_VIEWS = [
  {
    key: '0',
    id: '00-hero',
    label: '00 史詩鳥瞰',
    titleZh: '00-Hero｜全層史詩鳥瞰主視覺（對照 aerial.jpg）',
    pos: [0, 182, 1155],
    target: [0, 26, 145],
    fov: 50,
    refImage: '../../../floors/floor-090/assets/aerial.jpg',
    recommendedPhase: 'evening'
  },
  {
    key: '9',
    id: '00-layout',
    label: '00 結構母圖',
    titleZh: '00-Layout｜全層空間結構基準圖（對照 aerial-layout.jpg）',
    pos: [0, 198, 1095],
    target: [0, 18, 115],
    fov: 54,
    refImage: '../../../floors/floor-090/assets/aerial-layout.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '1',
    id: '01-overlook',
    label: '01 觀景長廊',
    titleZh: '01｜正南貼崖外懸半圓白大理石觀景台與下層階梯城郭（對照 views/01.jpg）',
    pos: [-18.2, 5.95, 809.2],
    target: [-88.0, -24.0, 818.0],
    fov: 54,
    refImage: '../../../floors/floor-090/assets/views/01.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '2',
    id: '02-megaclock',
    label: '02 主街仰望巨鐘',
    titleZh: '02｜守燈廊主街廣場仰望大斜角冷白鋼巨鐘與四柱桁架巨擺（對照 views/02.jpg）',
    pos: [0.0, 25.2, 382.0],
    target: [-3.0, 118.0, 225.0],
    fov: 62,
    refImage: '../../../floors/floor-090/assets/views/02.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '3',
    id: '03-tavern',
    label: '03 酒館玻璃穹頂',
    titleZh: '03｜星火大酒館一樓 16 肋拱玻璃穹頂暖廳與黃銅高壓巨型湯爐（對照 views/03.jpg）',
    pos: [57.5, 13.4, 577.5],
    target: [69.0, 15.2, 555.0],
    fov: 62,
    refImage: '../../../floors/floor-090/assets/views/03.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '4',
    id: '04-foundry',
    label: '04 鑄鐘坊與跨谷礦車',
    titleZh: '04｜東城三連拱白鋼鑄鐘坊大鍛廳與橫跨深谷往東南高崖礦場纜車（對照 views/04.jpg）',
    pos: [206.0, 19.8, 578.0],
    target: [198.0, 20.5, 518.0],
    fov: 64,
    refImage: '../../../floors/floor-090/assets/views/04.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '5',
    id: '05-crucible',
    label: '05 孤營與共鳴門',
    titleZh: '05｜北門《劍前最後孤營》・14m 機械共鳴門與遠眺劍塚（對照 views/05.jpg）',
    pos: [-12.0, 25.2, -365.0],
    target: [0.0, 32.0, -495.0],
    fov: 50,
    refImage: '../../../floors/floor-090/assets/views/05.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '6',
    id: '06-cairn',
    label: '06 星海圓形劍塚',
    titleZh: '06｜正北 Ø96m《無頂星海圓形劍塚》與 5.8m 白鋼巡禮者（對照 views/06.jpg）',
    pos: [0.0, 26.2, -478.0],
    target: [0.0, 28.5, -514.0],
    fov: 50,
    refImage: '../../../floors/floor-090/assets/views/06.jpg',
    recommendedPhase: 'night'
  },
  {
    key: '7',
    id: '07-winch',
    label: '07 250°懸崖物資站',
    titleZh: '07｜西南 250° 外懸物資站與大弧形石拱高架道（對照 views/07.jpg）',
    pos: [-792.0, 38.0, 338.0],
    target: [-320.0, 24.0, 445.0],
    fov: 52,
    refImage: '../../../floors/floor-090/assets/views/07.jpg',
    recommendedPhase: 'evening'
  },
  {
    key: '8',
    id: '08-alleys',
    label: '08 層疊窄巷天橋',
    titleZh: '08｜守燈廊立體梯田層疊窄巷與雙層石拱天橋（對照 views/08.jpg）',
    pos: [0.0, 7.6, 656.0],
    target: [0.0, 26.0, 515.0],
    fov: 58,
    refImage: '../../../floors/floor-090/assets/views/08.jpg',
    recommendedPhase: 'night'
  }
];

export const TELEPORT_POINTS = [
  { id: 'tp-plaza', nameZh: '轉移門星環大廣場 (0m)', x: 0, z: 686, yaw: Math.PI },
  { id: 'tp-overlook', nameZh: '正南半圓白大理石觀景台', x: 0, z: 808, yaw: 0 },
  { id: 'tp-tavern', nameZh: '主1 星火大酒館 2x 暖廳門口', x: 58, z: 592, yaw: -0.3 },
  { id: 'tp-foundry', nameZh: '主3 東城白鋼鑄鐘坊崖台', x: 185, z: 540, yaw: -Math.PI * 0.5 },
  { id: 'tp-waystation', nameZh: '微地標#2 東崖《深谷礦索中途驛》', x: 396, z: 468, yaw: 1.15 },
  { id: 'tp-quarry', nameZh: '東谷對岸《天穹隕鐵露天礦場》', x: 485, z: 432, yaw: 1.3 },
  { id: 'tp-west-market', nameZh: '廣場2 西門物資自由市集', x: -192, z: 582, yaw: 1.2 },
  { id: 'tp-arch-camp', nameZh: '微地標#1 西郊《斷拱守風營》', x: -372, z: 126, yaw: 0.65 },
  { id: 'tp-winch', nameZh: '西南 250° 外懸三巨臂物資站', x: -725, z: 265, yaw: 1.8 },
  { id: 'tp-north-gate', nameZh: '廣場3 北門出征誓師大廣場 (+22m)', x: 0, z: 355, yaw: Math.PI },
  { id: 'tp-last-camp', nameZh: '微地標#3 Boss門前《劍前最後孤營》', x: -8, z: -368, yaw: 0.2 },
  { id: 'tp-cairn', nameZh: '正北 Ø96m《無頂星海圓形劍塚》', x: 0, z: -474, yaw: Math.PI }
];
