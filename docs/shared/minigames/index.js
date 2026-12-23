// 生活技能小遊戲合集入口。各遊戲也可單獨 import。
export * from './core.js';
export { createFishing, eligibleFish, SAMPLE_FISH, FISH_MODES, RARITY_WEIGHT } from './fishing.js';
export { createHerbGathering, HERB_METHODS } from './herbs.js';
export { createBrew } from './alchemy.js';
export { createMining } from './mining.js';
export { createSmithing, smithingBonus, GLOW, glowOf } from './smithing.js';
export { createCooking, HEAT_BANDS } from './cooking.js';
export { createBugCatching } from './bugs.js';
export { createWoodcutting } from './woodcutting.js';
import { createFishing } from './fishing.js';
import { createHerbGathering } from './herbs.js';
import { createBrew } from './alchemy.js';
import { createMining } from './mining.js';
import { createSmithing } from './smithing.js';
import { createCooking } from './cooking.js';
import { createBugCatching } from './bugs.js';
import { createWoodcutting } from './woodcutting.js';

export const MINIGAMES = { fishing: createFishing, herbs: createHerbGathering, alchemy: createBrew, mining: createMining, smithing: createSmithing, cooking: createCooking, bugs: createBugCatching, woodcutting: createWoodcutting };
/** 依類型建立：createMinigame('fishing', opts)。未知類型回傳 null。 */
export function createMinigame(type, opts = {}) { const f = MINIGAMES[type]; return f ? f(opts) : null; }
