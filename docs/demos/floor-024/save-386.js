// 本層存檔 ↔ #386 共用存檔（aincrad-save）的轉接層。暫定，未接入遊戲：store.js 仍讀 save.js。
// 介面與 save.js 相同（saveKey / format / version / problem / openSave），呼叫端改 import 即可切換。
//
// 開關：useSharedSave(true) 且 connectSharedSave(共用模組的 openSave) 之後，openSave() 才走共用存檔；
// 任一條件不成立，或共用存檔讀不到、毀損、來自較新版本，都退回本層存檔（save.js），info().backend 說明走哪一邊。
//
// 共用存檔裡本層只寫一處：floor024_world.kv（setWorld），值仍是 save.js 的「鍵 → 文字」。其他樓層的資料、
// world_flags、inventory、key_items 一律不碰；寫入走 session.patch，由共用模組的 checkInvariants 再把關一次。
//
// 已知問題的防護（參考實作 save.js 的 pick()）：
// - 舊鍵 sao_save_state 被當成「另一份完整副本」，若時間戳較新就整份蓋過 IndexedDB，連帶把較新的 key_items 蓋回舊的。
//   這裡預設 legacy:null 開啟 session，不讓舊快照參與挑選；呼叫端硬要傳 legacy 時 info().warning 會記下。
// - 開啟時若讀到的 key_items 比上次見到的少（另一分頁或舊快照造成），本次只讀並記 warning，不再寫入。
// - 共用寫入是非同步的：setItem 先改記憶體、再排隊寫入；失敗不丟例外（無法同步丟），記在 info().error，flush() 可等結果。
import * as local from './save.js';

export const { saveKey, format, version, problem } = local;
const prefix = 'floor-024';

let enabled = false, sharedOpen = null;
// 開關。回傳目前狀態。
export function useSharedSave(on = true) { enabled = !!on; return enabled; }
export const sharedSaveOn = () => enabled && typeof sharedOpen === 'function';
// 接上共用模組的 openSave（或 null 拔掉）。
export function connectSharedSave(open) { sharedOpen = typeof open === 'function' ? open : null; }

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const kvOf = doc => {
  const kv = doc?.floor024_world?.kv;
  if (!plain(kv)) return {};
  return Object.fromEntries(Object.entries(kv).filter(([k, v]) => k.startsWith(prefix) && k !== saveKey && typeof v === 'string'));
};
const keyCount = doc => Array.isArray(doc?.key_items) ? doc.key_items.length : 0;

// 參數同 save.js，多出：shared（直接給共用 openSave，優先於 connectSharedSave）、adapter / legacy（傳給共用 session）。
export async function openSave({floor = 24, storage, now = () => new Date(), shared, adapter, legacy = null, seen = null} = {}) {
  if (floor !== 24) throw new Error('這是第 24 層的存檔');
  const open = shared ?? (enabled ? sharedOpen : null);
  const fallback = async why => {
    const save = await local.openSave({floor, ...(storage ? {storage} : {}), now});
    const info = save.info;
    return {...save, info:() => ({...info(), backend:'local', fallback:why}), flush:async () => true};
  };
  if (typeof open !== 'function') return fallback(enabled ? '共用存檔未接上' : '');

  let session, loaded;
  try {
    session = open({floor:24, adapter, legacy, channel:null, storage:null, dev:false});
    loaded = await session.load();
  } catch (e) { return fallback('共用存檔無法開啟：'+(e?.message || e)); }
  if (loaded.status === 'unusable') return fallback('共用存檔毀損');

  let data = kvOf(loaded.doc), savedAt = loaded.doc?.saved_at_iso ?? null, error = '', moved = 0;
  let warning = legacy ? '共用 session 帶了 legacy，舊快照可能蓋過較新的 key_items' : '';
  let readOnly = loaded.status === 'readonly';
  if (readOnly) warning = '共用存檔來自較新的版本，本次只讀';
  if (seen && Number.isInteger(seen.keyItems) && keyCount(loaded.doc) < seen.keyItems) {
    readOnly = true; warning = '共用存檔的關鍵物品比上次少，疑被舊快照覆蓋，本次只讀';
  }

  let queue = Promise.resolve(true);
  const push = () => {
    if (readOnly) throw new Error(warning || '共用存檔只讀');
    const snap = {...data};
    queue = queue.then(async () => {
      try {
        const r = await session.patch(w => { w.setWorld({...(w.world() ?? {}), kv:snap}); });
        if (!r?.ok) { error = '共用存檔拒絕寫入：'+(r?.status || '')+(r?.reason ? '/'+r.reason : ''); return false; }
        savedAt = r.doc?.saved_at_iso ?? now().toISOString(); error = '';
        return true;
      } catch (e) { error = String(e?.message || e); return false; }
    });
    return queue;
  };

  // 第一次開啟、共用裡還沒有本層資料：把本層存檔的內容搬進來一次（本層存檔保留不刪，可退回）。
  if (!readOnly && !Object.keys(data).length && !loaded.doc?.floor024_world?.migrated) {
    try {
      const old = JSON.parse((await local.openSave({floor, ...(storage ? {storage} : {}), now})).exportText()).data;
      data = {...old}; moved = Object.keys(old).length;
      const snap = {...data};
      const r = await session.patch(w => { w.setWorld({...(w.world() ?? {}), kv:snap, migrated:true}); });
      if (!r?.ok) { readOnly = r?.status === 'readonly'; error = '搬入共用存檔失敗'; moved = 0; }
      else savedAt = r.doc?.saved_at_iso ?? savedAt;
    } catch (e) { error = '搬入共用存檔失敗：'+(e?.message || e); moved = 0; }
  }

  const own = key => { if (!String(key).startsWith(prefix) || key === saveKey) throw new Error('不屬於本層的鍵：'+key); };
  return {
    getItem:key => data[key] ?? null,
    setItem(key, value) { own(key); if (readOnly) throw new Error(warning); data[key] = String(value); push(); },
    removeItem(key) { if (readOnly) throw new Error(warning); if (key in data) { delete data[key]; push(); } },
    info:() => ({savedAt, damaged:'', moved, keys:Object.keys(data).length, version, backend:'shared', readOnly, warning, error}),
    exportText:() => JSON.stringify({format, version, floor:24, savedAt, data}),
    importText(text) {
      let parsed;
      try { parsed = JSON.parse(text); } catch { return {ok:false, reason:'文字不是有效的 JSON'}; }
      const why = problem(parsed);
      if (why) return {ok:false, reason:why};
      if (readOnly) return {ok:false, reason:warning};
      data = {...parsed.data}; push();
      return {ok:true};
    },
    reset(keep = ['floor-024:settings']) {
      if (readOnly) throw new Error(warning);
      data = Object.fromEntries(keep.filter(k => k in data).map(k => [k, data[k]]));
      savedAt = null; push();
    },
    // 等排隊中的寫入結束；true 表示最後一次寫入成功。
    flush:() => queue,
  };
}
