import { cafeX, marketX } from './plaza.js'
import { springView } from './valley.js'
import { landmarkStops } from './landmarks.js'
import { debug } from './options.js'

const pi = Math.PI

// The nine landmarks, 01 to 09.
const [sanctuary, temple, windmill, observatory, monastery, theatre] = landmarkStops.map(([, ...point]) => point)
export const landmarks = [
  [-0.3, 9, 0.004, 0.17],
  sanctuary,
  temple,
  windmill,
  springView,
  observatory,
  monastery,
  [126.9, 213, 1.998, .34],
  theatre,
]
// The harbour town keeps its own places in the travel menu.
export const townStops = [
  ['三拱咖啡屋', 'Café', cafeX(-17.9), 8.45, -0.25, 0.148],
  ['玻璃市集', 'Market', marketX(7.91), 8.85, -1.006, 0.106],
  ['檸檬梯田', 'Terraces', -58.4, -10, -1.53, 0.02],
  ['晾網埠', 'Net Wharf', -42.4, 28.12, -2.14, 0.015],
  ['晚霞巷', 'Sunset lane', -46.2, 2.65, -0.064, 0.21],
]

// Survey views set the starting pose of the free camera.
export const surveys = [
  [3.26, 2.34, 12, -1.36, 0.176, '檸檬港灣', 'Lemon quay'],
  [-11.5, 7.42, 37, -0.284, -0.017, '港灣全景', 'Harbour'],
  [143, 9, 210, 1.29, .23, '三環燈塔', 'Lighthouse', 'light'],
  [139, 28, -72, 1.36, -0.27, '水車磨坊', 'Watermill', 'mill'],
  [8, 13.51, 3.27, -0.17, 0.092, '屋頂花園', 'Roof gardens'],
  [cafeX(-7.53), 2.95, 2.18, 1.001, 0.084, '三拱咖啡屋', 'Café terrace', 'cafe'],
  [0.08, 1.68, 3.92, pi, 0.086, '望海棧橋', 'Fishing pier'],
  [-18, 28, 48, 0.615, -0.558, '晚霞巷與晾網埠', 'Sunset lane', 'west'],
  [-35, 20, 0, 0.82, -0.55, '檸檬梯田', 'Lemon terraces', 'orchard'],
  [-26, 10, 44, 0.76, -0.47, '晾網埠', 'Net Wharf', 'wharf'],
  [168, 36, -61, -0.4, -0.59, '霧泉里', 'Mist springs', 'springs'],
  [0, 16.9, -46.6, pi, -0.28, '山城眺台', 'Hill lookout'],
  [25, 26, 106, -0.29, -0.69, '南岸吊橋', 'South crossing'],
  [33, 29, 47, 0.68, -0.39, '海岸鳥瞰', 'Bay aerial'],
  [marketX(14), 4.55, 13.6, -0.245, -0.23, '市集外廊', 'Market frontage', 'market'],
  [marketX(8), 1.75, -3, -pi / 2, -0.032, '玻璃市集', 'Market hall', 'hall'],
  [137, 50, -162, -0.85, -0.25, '鏡湖觀瀑台', 'Mirror Lake lookout', 'falls'],
  [150, 49, -154, -0.16, -0.15, '翡翠瀑布', 'Emerald Falls', 'streams'],
  [109, 32, 218, -1.713, -.21, '燈塔公會旗', 'Guild pennant', 'flag'],
  [-126,36,48,1.02,-.59,'漁人港','Fishermen’s harbour','port'],
  [-169,59,-109,.48,-.49,'薰衣草與風車','Lavender fields','farm'],
  [-20,53,-60,0,-.61,'千階山城','Hilltown','hill'],
  [146,33,-69,.75,-.32,'霧溪拱橋','Mist brook viaduct','rail'],
  [136,37,69,-.89,-.47,'白岩東岬','Marble cape','cape'],
  [-175,13,98,2.52,-.36,'月牙海灣','Crescent beach','beach'],
  [-37,17,144,-2.37,-.42,'水上別墅','Lagoon villas','lagoon'],
  [135,40,185,-.55,-.55,'白貓島','Whitecat Island','island'],
  [170,17,185,1.99,-.21,'引航燈橋','Lantern bridge','beacon'],
  [-4.34, 5.64, -4.62, -.44, -.40, '傳送門近景', 'Gate detail', 'gate-detail'],
  [0, 3.6, 1.3, 0, .06, '傳送門全景', 'Transfer gate', 'gate'],
]
if (debug) surveys.push([-9.9, .72, 1.3, 2.34, -.75, '石灰岩地磚', 'Limestone paving', 'stone'])
