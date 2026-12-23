// The daily commissions: floors/floor-024/quests/board-templates.md and system-design.md「任務板」. Text, places and rewards are written by hand;
// only the choice of templates and their parameters is random. Numbers are provisional. No DOM and no Three.js here.
import { cards as herbCards, giverOf } from './herb-data.js';
import { boardTypes, boardTemplates } from './life-data.js';
export const types = {patrol:'巡路',talk:'對話',search:'搜尋',collect:'收集',defeat:'擊敗',pick:'抽籤',gather:'採集',...boardTypes};
// Kinds and templates that need the shared minigames (fishing, brewing, herbs with a quality); never drawn while minigame-flag.js is off.
export const gameTypes = Object.keys(boardTypes);
export const needsGames = t => gameTypes.includes(t.type) || Boolean(t.minQuality);
export const grades = ['poor','normal','good','perfect'];
export const perDay = 3, changeHour = 4, exp = 10000; // the reward of a template: Col, and `n` pieces of one material (board-templates.md)

// Map metres. A spot is a place to walk to and look at.
export const spots = {
  'gauge-west':{center:[-433,1],reach:2.2,label:'查看西側水尺的刻線',area:'晨曦漁港'},
  'gauge-east':{center:[-426,-1],reach:2.2,label:'查看東側水尺的刻線',area:'晨曦漁港'},
  'needle-a':{center:[-429,-4],reach:2.2,label:'查看繫船柱旁的木梭',area:'晨曦漁港'},
  'needle-b':{center:[-433,1],reach:2.2,label:'查看網架下的木梭',area:'晨曦漁港'},
  'needle-c':{center:[-426,-1],reach:2.2,label:'查看碼頭邊的木梭',area:'晨曦漁港'},
  'post-a':{center:[-431.5,-5.5],reach:2.2,label:'查驗木柱上的藍印',area:'晨曦漁港'},
  'post-b':{center:[-427.5,2.5],reach:2.2,label:'查驗木柱上的藍印',area:'晨曦漁港'},
  'post-c':{center:[-435,-1.5],reach:2.2,label:'查驗木柱上的藍印',area:'晨曦漁港'},
  'post-d':{center:[-423.5,-4],reach:2.2,label:'查驗木柱上的藍印',area:'晨曦漁港'},
  'post-e':{center:[-431,5.5],reach:2.2,label:'查驗木柱上的藍印',area:'晨曦漁港'},
  'lid-red':{center:[-432,6.5],reach:2.2,label:'比對紅圈桶蓋',area:'晨曦漁港'},
  'lid-blue':{center:[-422.5,1.5],reach:2.2,label:'比對藍圈桶蓋',area:'晨曦漁港'},
  'leaf-a':{center:[-8,1457],reach:2.4,label:'查看逆流的葉堆',area:'蘆葦淺灘'},
  'leaf-b':{center:[-14,1456],reach:2.4,label:'查看水邊的葉堆',area:'蘆葦淺灘'},
  'plank-east':{center:[397.5,700.5],reach:2.2,label:'試踩東欄邊的木板',area:'決鬥小島'},
  'plank-desk':{center:[391,699.5],reach:2.2,label:'試踩裁判桌旁的木板',area:'決鬥小島'},
  // The pontoon market is not on the map yet, so the cards that need it are not drawn.
  'wheel-a':{center:[-648,3],reach:2.2,label:'查看輪軸下緣',area:'浮橋商業街'},
  'wheel-b':{center:[-652,-2],reach:2.2,label:'查看輪軸下緣',area:'浮橋商業街'},
  'wheel-c':{center:[-646,-5],reach:2.2,label:'查看輪軸下緣',area:'浮橋商業街'}
};

// Who hands a card out and takes it back: the folk stand where folk-places.js puts them, the rest at a desk of their own.
export const givers = {
  baker:{name:'烘焙師傅',center:[-103.5,38.8],reach:2.6,area:'帕納雷澤市集'},
  flower:{name:'花販',center:[-98.4,38.9],reach:2.6,area:'帕納雷澤市集'},
  child:{name:'小孩',center:[-94.7,38],reach:2.6,area:'帕納雷澤市集'},
  fisher:{name:'漁夫',center:[-92.7,39.3],reach:2.6,area:'帕納雷澤市集'},
  merchant:{name:'旅行商人',center:[-87.5,38.7],reach:2.6,area:'帕納雷澤市集'},
  guard:{name:'城鎮守衛',center:[-125.6,3.9],reach:2.8,area:'帕納雷澤西門'},
  mender:{name:'補網老人',center:[-435,3.4],reach:2.8,area:'晨曦漁港'},
  ferry:{name:'渡船工',center:[-426.3,-4.6],reach:2.6,area:'晨曦漁港'},
  fishmonger:{name:'魚販',center:[-23,-49.5],reach:3,area:'帕納雷澤魚攤'},
  clerk:{name:'澄',center:[-430,3],reach:2.8,area:'晨曦漁港'},
  scribe:{name:'禾恩',center:[392.6,702.6],reach:2.8,area:'決鬥小島'},
  wright:{name:'芮',center:[-650,0],reach:2.8,area:'浮橋商業街'},
  board:{name:'任務板',area:'帕納雷澤'},
  ...giverOf
};

// `needs` lists the places a card cannot be done without; one the map has no road to is not drawn.
// `params` lists what the day may choose from; `count` is an inclusive range.
// A `pick` card has two options of its own; the day draws one and it works like a card of that option's type.
export const templates = {
  'patrol-wick':{type:'patrol',title:'燈芯能撐多遠',giver:'guard',ask:'提燈走到舊城還剩多少油？替我跑一趟，好算巡夜的用量。',
    goal:'走到蘆葦淺灘與沉沒舊城之間的步道兩端',params:{route:['sunken-town--reed-shore']},done:'換班前添半壺就夠了。',reward:{col:220,item:'wood',n:1}},
  'talk-salt':{type:'talk',title:'鹽罐借給誰',giver:'mender',ask:'醃魚的鹽罐不見了，問問誰借去壓紙了。',
    goal:'詢問市集的旅行商人與烘焙師傅',params:{who:['merchant','baker'],count:[2,2]},done:'罐底沾了麵粉，這下有眉目了。',reward:{col:150,item:'silver',n:1}},
  'search-notch':{type:'search',title:'少了一格的水尺',giver:'clerk',ask:'水尺上有一格被船舷磨平了，幫我看看旁邊還剩幾道刻線。',
    goal:'到晨曦漁港查看指定水尺',params:{spot:['gauge-west','gauge-east']},done:'還好旁邊的半格沒磨掉。',reward:{col:140,item:'iron',n:1}},
  'collect-seal':{type:'collect',title:'漏水的餌盒',giver:'fisher',ask:'餌盒底下滲水了，帶點膠來補縫吧。',
    goal:'交付沉沒舊城潮凝掉落的潮凝膠',params:{item:['gel'],count:[1,2]},done:'擱在膝上試了一會兒，褲子還是乾的。',reward:{col:240,item:'wood',n:1}},
  'defeat-hook':{type:'defeat',title:'掛在腰間的釘袋',giver:'merchant',ask:'拾閘族扯走了釘袋，趁我撿釘子時替我看住路口。',
    goal:'在沉沒舊城擊敗拾閘族',params:{kind:['goblin'],count:[1,2]},done:'數齊了，連彎的那根也在。',reward:{col:340,item:'iron',n:1}},
  'patrol-harbor':{type:'patrol',title:'桶底還有冰',giver:'fishmonger',ask:'挑魚的人走得慢，替我看看哪段路曬得最久。',
    goal:'從城內走到晨曦漁港，再走回來',params:{route:['panareze--dawn-harbor']},done:'這一段我就換肩快走。',reward:{col:180,item:'silver',n:1}},
  'patrol-wheel':{type:'patrol',title:'車輪試路',giver:'wright',ask:'空車都顛掉了銷子，幫我挨段看看。',needs:['pontoon-market'],
    goal:'走完工棚側道，從一端到另一端',params:{route:['dawn-harbor--pontoon-market']},done:'這下知道該往哪兒墊木片了。',reward:{col:200,item:'iron',n:1}},
  'patrol-rope':{type:'patrol',title:'欄繩鬆了',giver:'scribe',ask:'上回有人倚著欄繩看湖，差點把鞋洗了。',
    goal:'走完東北步橋，從城端到小島',params:{route:['panareze--duel-island']},done:'我帶兩卷繩去換。',reward:{col:220,item:'wood',n:1}},
  'patrol-powder':{type:'patrol',title:'沾靴的白粉',giver:'guard',ask:'堤上撒了白粉，走一趟，看看哪一段全黏到靴底了。',
    goal:'走完蘆葦長堤，從城端到淺灘',params:{route:['panareze--reed-shore']},done:'我去那段鋪一層粗砂。',reward:{col:200,item:'wood',n:1}},
  'talk-market':{type:'talk',title:'少一只筐',giver:'merchant',ask:'空筐上有兩道紅漆，替我問問誰見過。',
    goal:'向指定的人轉述口信',params:{who:['flower','fisher'],count:[1,2]},done:'原來拿去墊花盆了！',reward:{col:100,item:'wood',n:1}},
  'talk-harbor':{type:'talk',title:'明早的口糧',giver:'baker',ask:'明天帶鹹卷還是圓包，得讓吃的人挑。',
    goal:'向指定的人轉述口信',params:{who:['ferry','mender'],count:[1,2]},done:'我在紙袋上各畫個記號。',reward:{col:140,item:'silver',n:1}},
  'talk-bridge':{type:'talk',title:'誰先過橋',giver:'clerk',ask:'先問推車的，再問守門的，免得兩頭都在等。',needs:['pontoon-market'],
    goal:'向指定的人詢問讓路時段',params:{who:['wright','guard'],count:[2,2]},done:'我把這段時間留給行人。',reward:{col:190,item:'iron',n:1}},
  'talk-bowl':{type:'talk',title:'誰的碗朝下',giver:'baker',ask:'攤上兩只碗，一只倒扣著，幫我問問誰還沒喝湯。',
    goal:'向指定的人詢問碗底的記號',params:{who:['flower','fisher'],count:[2,2]},done:'魚尾那只先別收，我把湯溫著。',reward:{col:150,item:'silver',n:1}},
  'search-needle':{type:'search',title:'漏掉的一針',giver:'mender',ask:'木梭掉在岸上了，找那支尾端缺角的。',
    goal:'到晨曦漁港調查指定地點',params:{spot:['needle-a','needle-b','needle-c']},done:'這角還是我學補網那年磕掉的。',reward:{col:120,item:'wood',n:1}},
  'search-leaf':{type:'search',title:'倒著走的葉子',giver:'scribe',ask:'幫我看看，哪幾撮碎葉偏往上游堆？',
    goal:'到蘆葦淺灘調查指定地點',params:{spot:['leaf-a','leaf-b']},done:'兩頭的箭頭果然對不上。',reward:{col:230,item:'silver',n:2}},
  'search-post':{type:'search',title:'認船靠刮痕',giver:'ferry',ask:'我那條船靠岸時蹭了漆，看看哪根柱上有藍印。',
    goal:'到晨曦漁港查驗藍印',params:{spot:['post-a','post-b','post-c','post-d','post-e']},done:'下回在那根柱上多纏圈麻繩。',reward:{col:130,item:'iron',n:1}},
  'search-chips':{type:'search',title:'木屑往哪飛',giver:'wright',ask:'有人把刨花掃進了軸座，找找哪只輪子底下還捲著木屑。',needs:['pontoon-market'],
    goal:'到浮橋商業街查看輪軸',params:{spot:['wheel-a','wheel-b','wheel-c']},done:'怪不得一推就往左偏。',reward:{col:160,item:'iron',n:1}},
  'collect-shell':{type:'collect',title:'一串小網墜',giver:'mender',ask:'只挑空的，裡頭住著螺的就留在原地。',
    goal:'交付空螺殼',params:{item:['shell'],count:[1,4]},done:'這一串沉得正好。',reward:{col:180,item:'wood',n:1}},
  'collect-saw':{type:'collect',title:'補一把細鋸',giver:'wright',ask:'木片太薄，借幾片蟹螯試試齒距。',needs:['pontoon-market'],
    goal:'交付鋸螯片',params:{item:['saw'],count:[1,2]},done:'試鋸過了，切口沒起毛。',reward:{col:260,item:'iron',n:1}},
  'collect-scale':{type:'collect',title:'透光的標籤',giver:'flower',ask:'我想在魚鱗上寫花名，淋了雨也能認。',
    goal:'交付帆紋鱗',params:{item:['scale'],count:[1,3]},done:'迎光一看，連葉脈都有了。',reward:{col:300,item:'silver',n:2}},
  'collect-fur':{type:'collect',title:'槳柄的軟墊',giver:'ferry',ask:'槳柄磨得掌心疼，想把狼毛塞進握套裡試試。',
    goal:'交付蘆灰狼毛',params:{item:['fur'],count:[1,3]},done:'這下握緊了也不刮手。',reward:{col:240,item:'wood',n:1}},
  'defeat-crab':{type:'defeat',title:'兩列泡泡',giver:'fisher',ask:'蟹把網腳夾住了，等牠衝過頭再動手。',
    goal:'在蘆葦淺灘擊敗鋸額澤蟹',params:{kind:['crab'],count:[1,3]},done:'總算能把網整張拉上來了。',reward:{col:320,item:'iron',n:1}},
  'defeat-perch':{type:'defeat',title:'簷下搶食',giver:'fishmonger',ask:'那魚躍起來時別急，等牠落下。',
    goal:'在沉沒舊城擊敗裂帆鱸',params:{kind:['perch'],count:[1,2]},done:'今天能安心收蝦籠了。',reward:{col:360,item:'silver',n:2}},
  'defeat-wolf':{type:'defeat',title:'蘆間的腳印',giver:'guard',ask:'西邊蘆叢有狼繞圈，替採集的人清條退路。',
    goal:'在蘆葦淺灘擊敗蘆影狼',params:{kind:['wolf'],count:[1,2]},done:'我這就帶人把落下的筐搬回來。',reward:{col:330,item:'wood',n:2}},
  'defeat-slime':{type:'defeat',title:'會挪窩的水窪',giver:'wright',ask:'舊城那兩灘東西竟會往工具箱底下鑽，幫我清出落腳處。',needs:['pontoon-market'],
    goal:'在沉沒舊城擊敗潮凝',params:{kind:['slime'],count:[1,2]},done:'這回箱子放下去，四個角都著地了。',reward:{col:330,item:'iron',n:1}},
  'pick-scent':{type:'pick',title:'一口袋的香氣',giver:'child',ask:'你別說攤名，問完偷偷告訴我，袋子裡的香味能不能吃。',
    goal:'向指定的人問香袋裡裝了什麼',options:{flower:{type:'talk',who:['flower']},baker:{type:'talk',who:['baker']}},done:'猜中了，這回換我出題！',reward:{col:130,item:'wood',n:1}},
  'pick-lid':{type:'pick',title:'桶沿的半個圈',giver:'fishmonger',ask:'桶蓋和桶身各有半個圈，幫我把兩半對起來。',
    goal:'到晨曦漁港比對桶蓋',options:{red:{type:'search',spot:'lid-red'},blue:{type:'search',spot:'lid-blue'}},done:'抬上肩也不怕蓋子滑掉了。',reward:{col:170,item:'silver',n:1}},
  'pick-plank':{type:'pick',title:'踩一拍聽兩聲',giver:'scribe',ask:'有塊板子踩一下會答兩聲，替我聽聽是哪塊。',
    goal:'到決鬥小島試踩木板',options:{east:{type:'search',spot:'plank-east'},desk:{type:'search',spot:'plank-desk'}},done:'我把底下那顆鬆釘敲緊了。',reward:{col:210,item:'iron',n:1}},
  'pick-scale':{type:'pick',title:'小秤找平',giver:'merchant',ask:'秤盤歪了一點，挑件小東西讓我墊在底下。',
    goal:'交付籤面指定素材',options:{shell:{type:'collect',item:'shell',count:1},saw:{type:'collect',item:'saw',count:1}},done:'兩個空盤總算齊平了。',reward:{col:260,item:'wood',n:1}},
  'pick-hook':{type:'pick',title:'撈鉤落腳處',giver:'fisher',ask:'鉤子卡在水邊，先把守在旁邊的傢伙引開再打。',
    goal:'在沉沒舊城擊敗指定目標',options:{slime:{type:'defeat',kind:'slime',count:1},goblin:{type:'defeat',kind:'goblin',count:1}},done:'鉤子撈上來了，還勾著一隻舊鞋。',reward:{col:330,item:'silver',n:1}}
};
// Herb commissions (quests/herb-quests.md): the plant has to be picked after the card is taken; one that was bought does not count.
const gather = Object.fromEntries(Object.entries(herbCards).map(([id,c]) => ['gather-'+id.slice(5),{type:'gather',title:c.title,giver:c.giver,ask:c.ask,goal:c.goal,
  params:{item:[c.herb],count:c.count},done:c.done,reward:c.reward,night:c.night,low:c.low}]));
Object.assign(templates,gather,boardTemplates);
// The starter card (board-templates.md「歡迎來到 24 層」): always first on the board until its reward has been claimed once, never drawn.
// Done by opening the board again after taking it, and handed in at the board itself.
export const starter = 'welcome-24';
templates[starter] = {type:'talk',title:'歡迎來到 24 層',giver:'board',starter:true,ask:'剛到帕納雷澤吧？先在這張單子上簽個名，再回頭看一眼任務板，就算報到完成。',
  goal:'接下委託後，再查看一次任務板',params:{who:['board'],count:[1,1]},done:'報到完成。藥水和鹹卷收好，出城前先去市集逛逛。',reward:{col:100,item:'potion',n:2,more:{bun:1}}};
export const names = {board:'任務板',fisher:'漁夫',flower:'花販',ferry:'渡船工',mender:'補網老人',baker:'烘焙師傅',guard:'城鎮守衛',merchant:'旅行商人',child:'小孩',wright:'芮'};
export const kinds = {crab:'鋸額澤蟹',wolf:'蘆影狼',perch:'裂帆鱸',slime:'潮凝',goblin:'拾閘族'};
export const routeNames = {'panareze--dawn-harbor':'帕納雷澤至晨曦漁港','panareze--reed-shore':'帕納雷澤至蘆葦淺灘','sunken-town--reed-shore':'蘆葦淺灘至沉沒舊城','panareze--duel-island':'帕納雷澤至決鬥小島','dawn-harbor--pontoon-market':'晨曦漁港至浮橋商業街'};
