// The picture of an item and its rarity frame. 128 px webp files in icons/, one for each id. No DOM here.
import { table } from './drops-data.js';
import { herbs, items as herbItems } from './herb-data.js';
import { items as lifeItems, fish } from './life-data.js';

// Herbs, herb potions and the recipe books; the pictures are stand-ins until concept-artist's drawings arrive under the same file names.
const herbIcons = Object.keys(herbItems);
export const iconIds = ['bait','bun','claw','core','crystal-calm','crystal-heal','crystal-warp','fang','film','fin','fur','gel','gill','iron','link','lockpick','lure-fish','lure-meat','mane','nail','pearl','pin','plate',
  'potion-rich','potion','ratchet','saw','scale','shard','shell','silver','spine','unlocker','wood','wrench'];
export const gearIds = ['a1','a2','a3','c1','c2','c3','r1','r2','r3','s1','s2','s3'].map(c => 'f024_'+c);
iconIds.push(...gearIds,'whet','brace','liner','plume','crest','beak','moss-shell','moss','spiral','glow-dust','moth-wing','glow-sac','wing-pair','gold-scale','gold-spine','gold-fin',...herbIcons,...Object.keys(lifeItems),'winter-wick','winter-horn','winter-shade','winter-soup','winter-lamp');
export const rarities = {common:{name:'一般',color:'#9fb1b8'},uncommon:{name:'少見',color:'#5fd08f'},rare:{name:'稀有',color:'#52b0ff'},epic:{name:'珍貴',color:'#c78cff'}};

const order = Object.keys(rarities);
// A piece that is only handed out as a rare drop is rare, one only the last hit gives is precious; the rest follow the lowest slot they drop from.
const known = {whet:'uncommon',brace:'uncommon',liner:'uncommon','potion-rich':'uncommon','crystal-calm':'uncommon','crystal-heal':'rare','crystal-warp':'rare',gill:'rare',core:'epic',shard:'epic'};
const derived = {};
for (const id of Object.keys(lifeItems)) known[id] = fish.find(f => f.item === id)?.rarity.replace('legendary','epic') ?? 'common';
for (const id of Object.keys(herbItems)) known[id] = herbs[id]?.rarity ?? (id.startsWith('recipe') ? 'rare' : 'uncommon');
for (const row of Object.values(table)) {
  for (const [id] of row.common) derived[id] = 'common';
  for (const [id,slot] of [[row.rare[0],'rare'],[row.last[0],'epic']]) if (!derived[id] || order.indexOf(slot) < order.indexOf(derived[id])) derived[id] = slot;
}
export const hasIcon = id => iconIds.includes(id);
export const iconFile = id => hasIcon(id) ? 'icons/'+id+'.webp' : null;
const tier = {1:'common',2:'uncommon',3:'rare'};
export const rarityOf = id => known[id] ?? derived[id] ?? (id.startsWith('f024_') ? tier[Number(id.at(-1) ?? 1)] ?? 'common' : 'common');
