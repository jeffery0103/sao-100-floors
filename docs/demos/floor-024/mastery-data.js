// How skills are learned on this floor (floors/floor-024/skills-design.md, "成長與學習流程"; the numbers are a draft of this floor).
// The first skill of each slot is the hero's own from the start. Every other one comes by a book, a quest or the guardian, and then
// asks for a proficiency in the weapon of the hero. No DOM here.
export const cap = 1000;
export const need = {book:50,quest:100,boss:300};
export const weapon = {kirito:{id:'one_handed_sword',name:'單手劍'},asuna:{id:'rapier',name:'細劍'},yuuki:{id:'one_handed_sword',name:'單手劍'}};
export const sourceName = {book:'技能書',quest:'任務',boss:'首領'};
export const most = 3; // proficiency a single cast gives at best

// The way of each skill that is not a starter, from the table of skills-design.md.
const ways = {
  quest:['rage_spike','vorpal_strike','lightning_fall','double_circular','spinning_shield','cross_block','flashing_penetrator'],
  boss:['vertical_square','meteor_break','deadly_sins','nova_ascension','starburst_stream','the_eclipse','quadruple_pain','neutron','starry_tear']
};
export const sourceOf = id => ways.quest.includes(id) ? 'quest' : ways.boss.includes(id) ? 'boss' : 'book';
export const bossFlag = 'flag_f024_bellback_defeated';

// What a proficiency adds for a cast that hit foes in `windows` different hits: 1, 2, or 3 and more.
export const gainOf = windows => Math.min(most,Math.max(0,windows));
