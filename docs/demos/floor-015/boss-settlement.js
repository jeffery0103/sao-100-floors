// ai_assisted: true · human_reviewed: false
// Merge a Floor 015 boss clear into the shared save (systems/save-schema.json v1.0).
// The arena runs on demo-scaled HP (1200 / 1480), so its HP only seeds a save that has none.
const FALCHION = 'item-f015-tide-cleaver-falchion';
const CURSOR_COLORS = ['Green', 'Orange', 'Red'];

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const intOr = (v, min, fallback) => (Number.isFinite(v) ? Math.max(min, Math.round(v)) : fallback);
const withItem = (list, item) => (list.includes(item) ? list : [...list, item]);

export function settleBossClear(prev, { handle, hp, hpMax, crystals, now = new Date() }) {
  // Not a save we understand: throw so the caller leaves the stored value alone.
  if (!isObject(prev)) throw new TypeError('unreadable save');
  const save = prev;
  const player = isObject(save.player) ? save.player : {};
  const prog = isObject(save.progression) ? save.progression : {};
  const list = (v, fallback = []) => (Array.isArray(v) ? v : fallback);

  const arenaHpMax = intOr(hpMax, 1, 1200);
  const nextHpMax = intOr(player.hp_max, 1, arenaHpMax);
  // A save with its own hp_max but no hp gets full health, never the arena's smaller number.
  const fallbackHp = Number.isFinite(player.hp_max) ? nextHpMax : intOr(hp, 0, nextHpMax);

  return {
    ...save,
    schema_version: '1.0',
    saved_at_iso: now.toISOString(),
    player: {
      ...player,
      handle: handle || player.handle || 'KIRITO',
      level: player.level ?? 28,
      exp: player.exp ?? 0,
      hp: Math.min(nextHpMax, intOr(player.hp, 0, fallbackHp)),
      hp_max: nextHpMax,
      col: player.col ?? 2800,
      cursor_color: CURSOR_COLORS.includes(player.cursor_color) ? player.cursor_color : 'Green'
    },
    progression: {
      ...prog,
      current_floor: 15,
      unlocked_floors: withItem(withItem(list(prog.unlocked_floors, [1, 15]), 15), 16),
      cleared_bosses: withItem(list(prog.cleared_bosses), 15),
      last_attack_bonuses: withItem(list(prog.last_attack_bonuses), FALCHION)
    },
    inventory: save.inventory || {
      equipped: { main_hand: FALCHION, off_hand: null, coat_armor: 'item-f015-brine-mist-coat', boots: null, accessory: null },
      items: [],
      crystals: { healing: crystals, antidote: 1, teleport: 1, corridor: 0 }
    },
    world_flags: {
      ...(save.world_flags || {}),
      flag_f015_sluice_gate_balanced: true,
      flag_f015_boss_cleared: true
    }
  };
}
