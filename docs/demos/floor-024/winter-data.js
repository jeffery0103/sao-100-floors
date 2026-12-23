// The year-end event of floors/floor-024/events/winter-night.md as data. No DOM and no Three.js here.
// Map metres: x east, y north (the scene's z is -y).

// 12/20 00:00 to 1/6 00:00 on the local calendar; a season is named after the year it began in.
export const span = {from:[12,20],until:[1,6]};
export function seasonOf(date) {
  const m = date.getMonth()+1, d = date.getDate();
  if (m === 12 && d >= span.from[1]) return date.getFullYear();
  if (m === 1 && d < span.until[1]) return date.getFullYear()-1;
  return null;
}

// The five pieces: name, section (see bag.js). None is sold, dropped or taken apart, and none is in the daily drop pool.
export const items = {
  'winter-wick':['油蠟燈芯','material'],
  'winter-horn':['霜紋帆角','material'],
  'winter-shade':['船紋燈罩','key'],
  'winter-soup':['薑汁魚湯','consumable'],
  'winter-lamp':['掌心歸帆燈','key']
};
export const keepIds = Object.keys(items);
export const consumables = {
  'winter-soup':{name:'薑汁魚湯',price:0,kind:'soup',seconds:300,cooldown:0,text:'五分鐘內減輕畫面邊緣的寒霧，不回復 HP；湖霧與停航照舊'}
};

export const capCol = 240; // Col from the three commissions in one season, however often anything is done again
export const marks = {wave:'波浪',fish:'魚尾',oars:'船槳'};
export const windward = '西北';

export const mast = {center:[-16,17],solid:1.3};
// Where the clients stand. `reach` in metres.
export const givers = {
  wind:{name:'燈匠朔',center:[-12.4,17],reach:2.4},
  sail:{name:'縫帆人苓',center:[-19.6,17],reach:2.4},
  lamp:{name:'守燈人岑',center:[-16,13.4],reach:2.4}
};
// The three wind-ropes of the first commission. The middle of the west-bank road is taken from the map when it is known.
export const ropes = {
  harbor:{label:'拉一拉港口的船繩',center:[-424.6,-7.2],reach:2.6,name:'港口繫船柱'},
  road:{label:'拉一拉石道的風繩',center:[-215,0],reach:2.6,name:'西岸石道中段',route:'panareze--dawn-harbor'},
  plaza:{label:'拉一拉廣場的風繩',center:[-16,20.6],reach:2.6,name:'廣場桅杆'}
};

export const quests = {
  wind:{title:'風從哪邊來',type:'巡路',col:60,items:['winter-wick','winter-soup'],
    ask:'今晚的風把旗繩扯得亂響。去港口繫船柱、西岸石道中段和廣場各拉一次風繩，回來告訴我風從哪邊來。',
    done:'西北。謝謝，燈芯和一碗薑汁魚湯拿去，別讓風把燈吹滅。'},
  sail:{title:'泥地裡的小帆',type:'搜尋',col:80,items:['winter-shade'],consumes:['winter-horn'],
    ask:'蘆葦淺灘背風的泥灣有隻背著舊帆的螃蟹。引牠到蘆屏後面讓牠失風，剪下拖在泥地的廢線，把帆角帶給我。',
    done:'這片帆角正好補燈罩。船紋選好了，燈罩縫好，拿去。'},
  lamp:{title:'留一盞給晚船',type:'對話',col:100,items:['winter-lamp'],consumes:['winter-wick','winter-shade'],requires:['wind','sail'],
    ask:'燈芯和燈罩都有了。把燈掛上絞盤，拉到第三道標記停住，替晚歸的船留一盞。',
    done:'亮了。這盞燈你帶著，船紋是你選的那一個。'}
};
export const order = ['wind','sail','lamp'];

// The frost-sail crab: sail out at 3 m for 2 s, then it slides with the wind (to the south-east) until it stands in the lee of the fixed reed screen,
// where it stops for 3 s. The bay is on the outer ring of the reed shallows, off the causeway, the observation point and the safe ground.
const screen = [-21.4,1450.8], wind = [Math.SQRT1_2,-Math.SQRT1_2];
export const crab = {
  level:39,
  screen,wind,
  lee:[screen[0]+wind[0]*1.6,screen[1]+wind[1]*1.6],
  home:[screen[0]-wind[0]*4.5,screen[1]-wind[1]*4.5],
  leeRadius:.8,
  warn:3,spread:2,stop:3,speed:1.1,
  cut:2.8,hide:14
};

// The cold snap and the look at night.
export const lit = hours => hours >= 18 || hours < 5;
// The cold night: thin snow on upward surfaces, and the light rain of the harbour is shown as fine snow. By day neither.
export const snowfall = (cold, hours, weather) => { const freezing = Boolean(cold) && lit(hours); return {freezing,fine:freezing && weather === 'light_rain'}; };
export const coldZones = ['panareze','dawn-harbor'];

// The middle of a road drawn as a line of points, by length; null when the map does not have it.
export function middleOf(points) {
  if (!points || points.length < 2) return null;
  const lengths = points.slice(1).map((p,i) => Math.hypot(p[0]-points[i][0],p[1]-points[i][1])), half = lengths.reduce((a,b) => a+b,0)/2;
  let walked = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (walked+lengths[i] >= half) {
      const u = lengths[i] ? (half-walked)/lengths[i] : 0;
      return [points[i][0]+(points[i+1][0]-points[i][0])*u,points[i][1]+(points[i+1][1]-points[i][1])*u];
    }
    walked += lengths[i];
  }
  return points.at(-1);
}
