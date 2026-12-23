// The one place that says which provider plays each part. To replace a system, write its provider and change its line here.
// What a provider must do: floors/floor-024/system-modules.md.
import { createHud, createBareHud } from './hud.js';
import { createSharedHud } from './hud-shared.js';
import { createSkillSystem } from './skill-system.js';
import { createLocalBag } from './bag.js';
import { openLocalStore } from './store.js';
import { createVitals } from './vitals.js';

const huds = new Map([['off',createBareHud],['shared',createSharedHud]]);

export const systems = {
  hud:name => huds.get(name) ?? createHud, // ?hud=off, ?hud=shared
  skills:createSkillSystem,
  bag:createLocalBag, // systems.bag({store})
  vitals:createVitals,
  store:openLocalStore
};
