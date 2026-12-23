// The save of this floor: one object with a version, under one key, in place of the keys that used to lie around. No DOM here.
// Its shape follows what #386 proposes for aincrad-save (openSave({floor}) gives an object the game reads and writes by key),
// so that the shared save can take this one's place: floors/floor-024/system-modules.md.
export const saveKey = 'floor-024:save', format = 'floor-024-save', version = 1;
const prefix = 'floor-024';

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// Why a text is not a save of this floor, or '' when it is one.
export function problem(value) {
  if (!plain(value) || value.format !== format) return '這不是第 24 層的存檔';
  if (!Number.isInteger(value.version) || value.version < 1) return '存檔沒有版本號';
  if (value.version > version) return '存檔來自較新的版本';
  if (!plain(value.data)) return '存檔內容缺失';
  for (const [key, text] of Object.entries(value.data)) {
    if (!key.startsWith(prefix) || key === saveKey) return '存檔含有不屬於本層的鍵：'+key;
    if (typeof text !== 'string') return '存檔的值必須是文字：'+key;
  }
  return '';
}

// `floor` is only checked, `storage` is the browser's by default. Never fails: a save that cannot be read is kept as it is, and
// the game plays on in memory (writes then throw, so that each module says it is not saved) until the player resets or imports.
const blocked = () => { throw new Error('瀏覽器擋住了本機儲存'); };
const browser = () => { try { return globalThis.localStorage; } catch { return {getItem:blocked,setItem:blocked,removeItem:blocked}; } };
export async function openSave({floor = 24, storage = browser(), now = () => new Date()} = {}) {
  if (floor !== 24) throw new Error('這是第 24 層的存檔');
  let data = {}, savedAt = null, damaged = '', moved = 0, shut = false;
  // A browser that refuses the storage at all: every read and write says so, as the bare storage did.
  const raw = (() => { try { return storage.getItem(saveKey); } catch { shut = true; return null; } })();
  if (raw !== null) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch { damaged = '存檔無法讀取'; }
    const why = damaged ? damaged : problem(parsed);
    if (why) {
      damaged = why;
      // The text itself stays; a copy is kept once so that it can be rescued by hand.
      try { if (storage.getItem(saveKey+'.damaged') === null) storage.setItem(saveKey+'.damaged',raw); } catch {}
    } else { data = {...parsed.data}; savedAt = parsed.savedAt ?? null; }
  }
  const snapshot = () => ({format,version,floor:24,savedAt,data});
  function write() {
    if (damaged) throw new Error('存檔毀損（'+damaged+'），本次進度不會保存');
    savedAt = now().toISOString();
    storage.setItem(saveKey,JSON.stringify(snapshot()));
  }
  // The keys of the days before the save: moved in once, and let go only when the new text has been read back.
  const old = () => {
    const found = [];
    try { for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k.startsWith(prefix) && k !== saveKey && k !== saveKey+'.damaged') found.push(k); } } catch {}
    return found;
  };
  if (!damaged) {
    const found = old();
    if (found.length) {
      const before = {...data}, at = savedAt;
      try {
        for (const key of found) data[key] = storage.getItem(key);
        write();
        if (JSON.parse(storage.getItem(saveKey)).data && found.every(k => JSON.parse(storage.getItem(saveKey)).data[k] === data[k])) { found.forEach(k => storage.removeItem(k)); moved = found.length; }
      } catch { data = before; savedAt = at; }
    }
  }
  return {
    getItem:key => { if (shut) blocked(); return data[key] ?? null; },
    setItem(key, value) {
      if (shut) blocked();
      const before = data[key];
      data[key] = String(value);
      try { write(); } catch (error) { if (before === undefined) delete data[key]; else data[key] = before; throw error; }
    },
    removeItem(key) { if (shut) blocked(); if (key in data) { delete data[key]; write(); } },
    // What the menu shows: when it was saved, and whether the stored text was left alone.
    info:() => ({savedAt,damaged,moved,keys:Object.keys(data).length,version}),
    exportText:() => JSON.stringify(snapshot()),
    // Replaces everything by a text from exportText(). Nothing changes when the text is wrong.
    importText(text) {
      let parsed;
      try { parsed = JSON.parse(text); } catch { return {ok:false,reason:'文字不是有效的 JSON'}; }
      const why = problem(parsed);
      if (why) return {ok:false,reason:why};
      data = {...parsed.data};
      damaged = '';
      try { write(); } catch { return {ok:false,reason:'瀏覽器拒絕保存'}; }
      return {ok:true};
    },
    // The progress of the floor starts again; the settings stay, they belong to the player and not to the run.
    reset(keep = ['floor-024:settings']) {
      const kept = Object.fromEntries(keep.filter(k => k in data).map(k => [k,data[k]]));
      data = kept;
      damaged = '';
      savedAt = null;
      write();
    }
  };
}
