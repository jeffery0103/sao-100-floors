// Shared save (S06): level, EXP, Col, items, this floor's flags and choices. Every change goes through save.patch(); `now` mirrors what the player has.
// ?dev=1 and tests never touch the player's save. ai_assisted: true, human_reviewed: false
import { openSave } from '../../../../shared/aincrad-save/save.js';
import { ITEMS } from './quests.mjs';

export const expToNext = lv => Math.round(120 * Math.pow(lv, 1.85));      // systems/CORE_MECHANICS_SPEC.md section 1
export const ENTRY = 84, FLOOR = 74;                                      // recommended level 82-88
const empty = () => ({ level: ENTRY, exp: 0, col: 0, items: {}, flags: {}, choice: {}, picks: null });

export async function createProgress({ dev = false, onNotice = () => {}, onLevel = () => {}, onChange = () => {} } = {}) {
  const now = empty(); let save = null, writable = false;
  // A level below this floor's band, or a save that only holds a placeholder, plays at ENTRY without touching the saved level or EXP.
  let synced = true;
  const read = doc => { if (!doc) return; const own = doc.floor074_world ?? {}; synced = !!doc.save_meta?.placeholder_player || doc.player.level < 78; now.level = synced ? ENTRY : doc.player.level; now.exp = synced ? 0 : doc.player.exp; now.col = doc.player.col; now.flags = { ...doc.world_flags }; now.items = {}; for (const i of doc.inventory.items) now.items[i.item_id] = (now.items[i.item_id] ?? 0) + i.qty; now.choice = own.choice ?? {}; now.picks = own.picks ?? null; };
  if (!dev) try { save = openSave({ floor: FLOOR, onStorageIssue: ({ notice }) => onNotice(notice) }); const s = await save.load(); if (s.status === 'ok') read(s.doc); else if (s.status !== 'empty') onNotice(s.notice ?? { zh: '讀不到共用存檔，這次的進度不會保存。', en: 'The shared save could not be read. Progress will not be kept this time.' }); writable = s.status === 'ok' || s.status === 'empty' || s.status === 'unavailable' && s.reason !== 'legacy-unreadable'; } catch (e) { console.warn('save', e); }
  // local changes the mirror first, so the game never waits; write gets the save's writer.
  let queue = Promise.resolve();
  function change(local, write) { local(now); onChange(now); if (!writable) return Promise.resolve({ ok: false, status: 'off' }); return queue = queue.then(() => save.patch(w => { write(w); })).then(r => { if (!r.ok) console.warn('save', r.status, r.reason); return r; }, e => { console.warn('save', e); return { ok: false }; }); }
  await change(() => {}, w => { w.enterFloor(); });
  return {
    now, get synced() { return synced; }, get writable() { return writable; }, get level() { return Math.max(1, now.level); }, need: () => expToNext(now.level), idle: () => queue,
    gain({ exp = 0, col = 0, items = {} }) { let up = 0; const before = now.exp, add = Object.entries(items).filter(([, n]) => n > 0); let delta = 0, level = 0; return change(s => { s.exp += exp; s.col += col; while (s.level < 100 && s.exp >= expToNext(s.level)) { s.exp -= expToNext(s.level); s.level++; up++; } for (const [id, n] of add) s.items[id] = (s.items[id] ?? 0) + n; delta = s.exp - before; level = s.level; if (up) onLevel(s.level); }, w => { if (!synced) { if (delta) w.addExp(delta); if (up) w.raiseLevel(level); } if (col) w.addCol(col); for (const [id, n] of add) w.addItem(id, n, { category: ITEMS[id].cat, name_zh: ITEMS[id].zh, name_en: ITEMS[id].en }); }); },
    use(id) { if (!(now.items[id] > 0)) return false; change(s => { s.items[id]--; }, w => { w.removeItem(id, 1); }); return true; },
    flag(set) { const list = Object.entries(set); if (list.length) change(s => Object.assign(s.flags, set), w => { for (const [k, v] of list) w.setFlag(k, v); }); },
    choose(quest, step, id) { change(s => { (s.choice[quest] ??= {})[step] = id; }, w => { w.setWorld({ ...w.world(), choice: structuredClone(now.choice) }); }); },
    picks(p) { change(s => { s.picks = structuredClone(p); }, w => { w.setWorld({ ...w.world(), picks: structuredClone(p) }); }); },
    exportFile: () => save?.exportFile(), dispose() { save?.close(); },
  };
}
