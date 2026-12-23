// What the townspeople say, from floors/floor-024/folk-dialogue.md. Plain data: no DOM and no Three.js.
// `time` is 早, 午 or 夜; `weather` is clear, rain or fog; `flag` is a story switch of floors/floor-024/main-story.md; `info` lines
// are the fallback. Item: 售 sells it, 贈 gives it (shown only, there is no shop yet).
export const bands = {早:[6,11],午:[11,18],夜:[18,22]};
export const weathers = {clear:'晴',light_rain:'雨',lake_fog:'霧'};
// Order of the story: the later one wins when both are on.
export const stages = ['flag_f024_channel_open','flag_f024_bellback_defeated'];

export const folkLines = {
  fisher:{name:'漁夫',item:{kind:'售',text:'軟木浮子，頂端塗了朱紅漆，隔著碎浪也好認。'},lines:[
    {time:'早',weather:'clear',text:'日頭一照，魚都躲到船底吃早飯去啦。'},
    {time:'午',weather:'light_rain',text:'雨點打得浮子直跳，害我白提了八回竿。'},
    {weather:'lake_fog',text:'霧裡聽見撲通一聲，這下誰也說不準那魚有多大了。'},
    {time:'夜',text:'今晚這條留給我，肚裡那隻蝦還掛著我的鉤呢！'},
    {flag:'flag_f024_channel_open',text:'漂木拐進側渠，我那根卡在柵上的浮子也跟著跑啦。'},
    {flag:'flag_f024_bellback_defeated',text:'撞鐘背甲倒了，往後我再說魚是給鐘聲嚇跑的，誰還信啊？'},
    {info:true,text:'沉沒舊城的屋簷下要是有道水紋越收越尖，快離水，裂帆鱸要跳了！'}]},
  flower:{name:'花販',item:{kind:'贈',text:'壓花書籤，薄紙裡夾著一朵朝湖面開的小黃花。'},lines:[
    {time:'早',weather:'clear',text:'趁早上涼快，我替你把花腳包點濕布吧。'},
    {time:'午',weather:'light_rain',text:'這場雨倒替我省了半桶水。'},
    {weather:'lake_fog',text:'霧裡挑花就閉上眼，先聞聞左手這束。'},
    {time:'夜',text:'晚上要送人呀，挑這枝，剛好趕得上開花。'},
    {flag:'flag_f024_channel_open',text:'聽說白穗能從柵下漂過來了，替我瞧瞧穗尖還完整嗎？'},
    {flag:'flag_f024_bellback_defeated',text:'要上樓了嗎，這回給你挑朵壓在書裡也好看的。'},
    {info:true,text:'蘆葦淺灘雨後偶爾能見到琥珀色的白穗螺，貼著蘆葦莖找找看。'}]},
  baker:{name:'烘焙師傅',item:{kind:'售',text:'船工鹹卷，麵皮捲進粗鹽，單手就能撕開。'},lines:[
    {time:'早',weather:'clear',text:'太陽都曬到案板了，頭一爐還剩個邊角，要嚐嚐嗎？'},
    {time:'午',weather:'light_rain',text:'午雨來得急，快把紙袋往懷裡收！'},
    {weather:'lake_fog',text:'起霧停船，我就把下一盤揉小些，分給候船的人。'},
    {time:'夜',text:'這麼晚還聞得到麵包香，多半是我袖口沾的。'},
    {flag:'flag_f024_channel_open',text:'漂木讓了道，這盤船員吃的鹹卷總算能排進爐了。'},
    {flag:'flag_f024_bellback_defeated',text:'你把撞鐘背甲打倒啦，今天這爐大圓包的頭一刀歸你！'},
    {info:true,text:'從晨曦漁港走工棚側道就到浮橋商業街，我扛麵粉都走那兒。'}]},
  mender:{name:'補網老人',item:{kind:'贈',text:'結樣短繩，同一段麻繩上留著正反兩個網結供人比對。'},lines:[
    {time:'早',weather:'clear',text:'早上的光斜著穿過網，哪兒漏一眼都藏不住。'},
    {time:'午',weather:'light_rain',text:'下雨線一緊，這個結得多留半指。'},
    {weather:'lake_fog',text:'霧再厚也不礙事，來，摸摸這兩個結有哪兒不同。'},
    {time:'夜',text:'夜裡收針得數兩遍，我可吃過一次虧。'},
    {flag:'flag_f024_channel_open',text:'漂木走側渠了，往後主渠裡撈起的網興許能少幾道長口子。'},
    {flag:'flag_f024_bellback_defeated',text:'撞鐘背甲倒下那會兒，你手抖不抖，還能穿得過這針眼嗎？'},
    {info:true,text:'蘆葦淺灘的泥裡冒兩排泡就退回石階，鋸額澤蟹追到那兒便罷了。'}]},
  ferry:{name:'渡船工',lines:[
    {time:'早',weather:'clear',text:'大清早就這麼亮，我在船底都睡不住。'},
    {time:'午',weather:'light_rain',text:'午飯先擱著，等我把座板上的雨水刮乾淨。'},
    {weather:'lake_fog',text:'霧一起就停開，已經離岸的那艘會跑完這趟。'},
    {time:'夜',text:'晚上替我聽聽，這船板是不是一踩就叫？'},
    {flag:'flag_f024_channel_open',text:'看見漂木轉彎那一下，我才敢鬆開手裡這把篙。'},
    {flag:'flag_f024_bellback_defeated',text:'撞鐘背甲總算安靜了，明早能不能開船還得看風和霧。'},
    {info:true,text:'去決鬥小島要是等不及，就沿西岸石道回帕納雷澤，再走東北步橋。'}]},
  guard:{name:'城鎮守衛',lines:[
    {time:'早',weather:'clear',text:'早，趁天晴把鞋帶繫緊，前頭可有翹起來的板釘。'},
    {time:'午',weather:'light_rain',text:'午間這陣雨把石道淋透了，轉彎慢些。'},
    {weather:'lake_fog',text:'霧裡別光跟著腳步聲走，先說你要去哪兒。'},
    {time:'夜',text:'夜裡過門請把長槍立直，多謝。'},
    {flag:'flag_f024_channel_open',text:'側渠開了，進閘室前記住，蘆葦一倒就往穩固的平台移。'},
    {flag:'flag_f024_bellback_defeated',text:'上行階梯已通，去第25層出口的隊伍請先點齊人數。'},
    {info:true,text:'要練身手就往東走，帕納雷澤的訓練場在轉移門廣場東北邊。'}]},
  child:{name:'小孩',item:{kind:'贈',text:'水窪小地圖，紙上用一圈麵包屑印子標出了小島。'},lines:[
    {time:'早',weather:'clear',text:'早上太陽把我的小湖曬掉一半啦！'},
    {time:'午',weather:'light_rain',text:'中午一下雨，麵包攤就變成島了！'},
    {weather:'lake_fog',text:'霧這麼白，你猜我藏了幾座島？'},
    {time:'夜',text:'天黑以後，水裡那盞燈也跟我一起跑耶！'},
    {flag:'flag_f024_channel_open',text:'你看，我也挖了條側渠，小樹枝真的會自己轉彎！'},
    {flag:'flag_f024_bellback_defeated',text:'你打贏撞鐘背甲了，那我能在地圖頂上多畫一層樓嗎？'},
    {info:true,text:'決鬥小島往北有條高架步道，一直走就到蘆葦淺灘，我畫給你看！'}]},
  merchant:{name:'旅行商人',item:{kind:'售',text:'雙扣綁貨帶，兩枚扁扣能把散開的行囊束成一包。'},lines:[
    {time:'早',weather:'clear',text:'早上的陽光真好，站這兒就能數清箱蓋上的記號。'},
    {time:'午',weather:'light_rain',text:'午雨打濕了秤盤，等我擦乾再秤給你。'},
    {weather:'lake_fog',text:'霧裡船停了，港裡存的魚照樣有人往市集搬。'},
    {time:'夜',text:'入夜才來問價，倒是個肯等的行家。'},
    {flag:'flag_f024_channel_open',text:'漂木進了側渠，這筆繞道的腳錢我先拿炭筆圈起來。'},
    {flag:'flag_f024_bellback_defeated',text:'第25層出口一開，來問我買綁貨帶的全是背長槍的。'},
    {info:true,text:'浮橋商業街通往帕納雷澤的貨運浮橋得修好才能走貨車。'}]}
};
