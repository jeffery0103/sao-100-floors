// ?selftest=1 : the whole-floor map's data against README section 1 (topology, not pixels). Called from selftest.js with its `ok`.
import {FALLBACK} from './world-data.js';
import * as T from './render/terrain.js';
import {atlasPlaces, toMap, centre, ORDER, RADIUS, DIAMETER_M, youAngle} from './atlas.js';
import {STRINGS} from './i18n.js';

export default function atlasTests(ok){
  const S = FALLBACK, P = Object.fromEntries(atlasPlaces(S).map(p => [p.id, p])), road = x => T.roadZ(x), dist = id => Math.hypot(toMap(S, P[id]).x, toMap(S, P[id]).y);
  ok("[全層圖] 直徑 5.2 km（README diameter_km）", DIAMETER_M === 5200 && RADIUS === 2600);
  ok("[全層圖] 15 個地名一個不少、不重複，且都有中英文字串", ORDER.length === 15 && new Set(ORDER).size === 15 && ORDER.every(id => P[id] && STRINGS.core.zh['core.atlas.' + id] && STRINGS.core.en['core.atlas.' + id]));
  ok("[全層圖] 每個地名都在圓盤內", ORDER.every(id => dist(id) < RADIUS - 100));
  ok("[全層圖] 圓盤中心在石柱 4、5 的正中（x 1400）", centre(S).x === 1400);
  ok("[全層圖] 穹頂市集在鎮中央，燈籍所在它東側（x 較小）、榨油坊在西側（x 較大）", P.register.x < P.dome.x && P.dome.x < P.oil.x && Math.abs(P.dome.x - P.town.x) < 5);
  ok("[全層圖] 轉移門在鎮的東端、茶屋在脊緣（鎮的北緣）", P.gate.x < P.town.x - P.town.w / 2 + 40 && P.tea.z < P.dome.z && P.tea.z - (P.town.z - P.town.h / 2) < 60);
  ok("[全層圖] 邁延本城長約 1.3 km、全都在谷的南脊上（z 大於谷底南麓 290）", P.town.w === 1300 && ORDER.filter(i => ['town', 'dome', 'register', 'oil', 'tea', 'gate'].includes(i)).every(i => P[i].z > 290));
  ok("[全層圖] 梯丘在鎮的南邊（再往圓盤外緣）", P.terraces.z > P.town.z + P.town.h / 2);
  ok("[全層圖] 貨運坡道在東端（石柱 1 之外，x < 0）、迷宮塔在西端（石柱 8 之外）", P.ramp.x < 0 && P.tower.x > T.valleyLength(S));
  ok("[全層圖] 碎鏡坡在塔西、鏡柱基座在碎鏡坡更西（攻略順序：塔 → 碎鏡坡 → 基座）", P.tower.x < P.scree.x && P.scree.x < P.base.x);
  ok("[全層圖] 燈籍驛在北坡半腰（谷底以北，離路 100 m 以上）、舊燈窖緊挨著它", P.station.z < road(P.station.x) - 100 && Math.abs(T.valleyHeight(P.station.x, P.station.z, S, false) - 190) < 3 && Math.hypot(P.cellar.x - P.station.x, P.cellar.z - P.station.z) < 150);
  ok("[全層圖] 白燈窪在石柱 4～5 之間、四根巨柱之內；夜梁下在同一段的路上", P.hollow.x > 1200 && P.hollow.x < 1600 && T.pillarSites(S).every(p => Math.abs(p.x - P.hollow.x) <= P.hollow.w / 2 + 1) && P.beam.x === P.hollow.x && Math.abs(P.beam.z - road(P.beam.x)) < 1);
  const mx = id => toMap(S, P[id]).x;
  ok("[全層圖] 東在右、西在左、北在上：貨運坡道在右、迷宮塔在左（畫面 x），石柱 1 在石柱 8 右邊；往南（z 大）在下；朝西的箭頭指左、朝南指下", mx('ramp') > 0 && mx('tower') < 0 && mx('gate') > mx('dome') && mx('dome') > mx('oil') && mx('scree') > mx('base') && toMap(S, {x: 0, z: 0}).x > toMap(S, {x: T.valleyLength(S), z: 0}).x && toMap(S, P.town).y > toMap(S, P.station).y && Math.abs(Math.cos(youAngle(0)) + 1) < 1e-9 && Math.sin(youAngle(Math.PI / 2)) > 0.99);
  ok("[全層圖] 暗夜交易道沿北壁：路在谷底北緣附近、白燈窪在路的南邊", road(1400) < 0 && P.hollow.z > road(1400));
}
