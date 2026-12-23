import { consumables } from './shop-data.js';
import { items as winterItems } from './winter-data.js';
import { aux } from './gear-data.js';
import { items as herbItems } from './herb-data.js';
import { items as toolItems } from './tool-data.js';
import { items as lifeItems } from './life-data.js';
// What the monsters drop: floors/floor-024/items/drops.md. Chances are provisional. No DOM and no Three.js here.
// Per kind: two ordinary drops, one rare one and one only the last hit can give. Each is rolled alone and gives one piece.
export const items = {
  ...winterItems,
  ...herbItems,
  ...toolItems,
  ...lifeItems,
  ...Object.fromEntries(Object.entries(aux).map(([id,a]) => [id,[a.name,'material']])),
  saw:['鋸螯片','material'],shell:['空螺殼','material'],silver:['湖底銀沙','material'],claw:['雙齒螯尖','material'],
  scale:['帆紋鱗','material'],spine:['透脊魚骨','material'],fin:['完整帆鰭','material'],
  fur:['蘆灰狼毛','material'],nail:['硬爪','material'],fang:['狼王利齒','material'],mane:['銀背頸鬃','material'],
  gel:['潮凝膠','material'],pearl:['凝層珠','material'],film:['透明膠膜','material'],
  wood:['針葉硬木','material'],pin:['舊閘釘','material'],iron:['黑岩重鐵','material'],wrench:['刻號扳手','material'],
  gill:['回瀾鰓絲','material'],core:['鐘槌心核','material'],shard:['撞鐘背甲殼片','key'],
  link:['閘鏈節','material'],ratchet:['密齒棘輪','material'],plate:['鏽衛面牌','material'],
  plume:['霧翼羽','material'],crest:['霧珠冠羽','material'],beak:['長喙尖','material'],
  'moss-shell':['苔殼片','material'],moss:['濕苔球','material'],spiral:['完整螺旋殼','material'],
  'glow-dust':['螢粉','material'],'moth-wing':['蛾翅片','material'],'glow-sac':['螢心囊','material'],'wing-pair':['整對螢翅','material'],
  'gold-scale':['金鱗片','material'],'gold-spine':['金脊魚骨','material'],'gold-fin':['整片金帆鰭','material'],
  ...Object.fromEntries(Object.entries(consumables).map(([id,c]) => [id,[c.name,'consumable']]))
};

export const table = {
  crab:{common:[['saw',.65],['shell',.4]],rare:['silver',.08],last:['claw',.12]},
  perch:{common:[['scale',.7],['silver',.25]],rare:['spine',.07],last:['fin',.1]},
  wolf:{common:[['fur',.6],['nail',.35]],rare:['fang',.05],last:['mane',.12]},
  slime:{common:[['gel',.7],['silver',.2]],rare:['pearl',.06],last:['film',.15]},
  goblin:{common:[['wood',.5],['pin',.4]],rare:['iron',.09],last:['wrench',.1]},
  guard:{common:[['iron',.45],['link',.35]],rare:['ratchet',.06],last:['plate',.08]},
  heron:{common:[['plume',.6],['silver',.25]],rare:['crest',.07],last:['beak',.12]},
  snail:{common:[['moss-shell',.65],['moss',.4]],rare:['iron',.08],last:['spiral',.12]},
  moth:{common:[['glow-dust',.7],['moth-wing',.4]],rare:['glow-sac',.06],last:['wing-pair',.15]},
  goldperch:{common:[['gold-scale',.8],['silver',.5]],rare:['gold-spine',.1],last:['gold-fin',.25]}
};

// The floor guardian (drops.md): the first kill gives 3 silver sand, 2 iron and the core, every kill after that one piece of each ordinary
// kind and a rate cut by the times it was beaten. The Col and the key item of the first kill are given by progress.js.
export const bossFirst = {col:3000,key:'shard'};
export function rollBoss(count, rate, random = Math.random) {
  const first = count === 0, out = [];
  const common = (id, many) => { if (first || random() < rate) for (let i = 0; i < (first ? many : 1); i++) out.push({id,rare:false}); };
  common('silver',3);
  common('iron',2);
  if (random() < .25*rate) out.push({id:'gill',rare:true});
  if (first) out.push({id:'core',rare:true});
  return out;
}

// Pieces that fall from a kill: {id, rare}. "rare" marks the rare slot and the last-hit slot; "last" is true for the one who struck last
// (the solo player always did); "random" gives [0,1).
export function roll(kind, last = true, random = Math.random) {
  const row = table[kind];
  if (!row) return [];
  const list = [...row.common.map(c => [...c,false]),[...row.rare,true],...(last ? [[...row.last,true]] : [])];
  return list.filter(([,chance]) => random() < chance).map(([id,,rare]) => ({id,rare}));
}