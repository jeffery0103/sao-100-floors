// aincrad-save：F001–F099 共用存檔與背包層（RFC #386 參考實作）
// AI-assisted（Claude Code），經 jeffery0103 校閱。純 ES module，無相依套件，瀏覽器與 Node 18+ 皆可執行。
//
// 原則：
// 1. 寫入前一律重新讀取最新存檔，在同一個交易裡改完寫回（IndexedDB 為原子交易）。
// 2. 每層只改自己的東西：自己的 flag_fNNN_*、自己的 floorNNN_world、這次新增或移除的物品。
// 3. 看不懂的欄位、別層的旗標和資料原樣保留，不刪、不重排。
// 4. 存檔無法解析或版本太新時，不寫入，交由玩家決定。

export const WRITE_VERSION = '1.0'; // v1.1 欄位全是選填，v1.0 驗證器也會通過；版本字串何時改由站長決定
export const DB_NAME = 'aincrad-save';
export const STORE = 'saves';
export const SLOT = 'main';
export const LEGACY_KEY = 'sao_save_state';
export const EXPORT_KEY = 'last-export';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const CATEGORIES = ['equipment', 'consumable', 'material'];
// 過渡期還直接讀寫舊鍵 sao_save_state 的樓層。舊鍵比共用存檔新時，只採用這些樓層會寫的部分（見 mergeLegacy）
export const LEGACY_WRITERS = ['f015'];
// 停止鏡像的開關：第 15 層改用本模組、實機驗證後，由站長在這裡改成 false（全站一起停）。
// false 時不再同步寫回舊鍵，也不再回讀舊鍵；共用存檔是空的時仍會匯入一次。
export const LEGACY_MIRROR = true;
export const EQUIP_SLOTS = ['main_hand', 'off_hand', 'coat_armor', 'boots', 'accessory'];
export const CRYSTALS = ['healing', 'antidote', 'teleport', 'corridor'];

const FLAG_RE = /^flag_f\d{3}_[a-z0-9_]+$/;
const WORLD_RE = /^floor\d{3}_world$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= min && v <= max;
const isFlagValue = (v) => typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function floorTag(n) {
  if (!isInt(n, 1, 100)) throw new RangeError(`floor must be 1–100, got ${n}`);
  return String(n).padStart(3, '0');
}

// systems/progression-curve.yaml 各幕 player_level_range 的下限
const ACT_ENTRY = [[10, 1], [20, 21], [30, 34], [40, 46], [50, 56], [60, 68], [75, 78], [85, 94], [95, 106], [100, 118]];
export const entryLevel = (floor) => ACT_ENTRY.find(([last]) => floor <= last)[1];
// systems/CORE_MECHANICS_SPEC.md §2
export const hpMax = (lv) => Math.round(250 + (lv - 1) * 140 + Math.pow(lv - 1, 1.52) * 5.8);

export function createDefault(floor, handle = 'PLAYER', now = new Date()) {
  const tag = floorTag(floor);
  const level = entryLevel(floor);
  const hp = hpMax(level);
  return {
    schema_version: WRITE_VERSION,
    saved_at_iso: now.toISOString(),
    player: { handle, level, exp: 0, hp, hp_max: hp, col: 0, cursor_color: 'Green' },
    progression: { current_floor: floor, unlocked_floors: [1], cleared_bosses: [] }, // 只有 clearBoss() 會解鎖新樓層
    inventory: {
      equipped: Object.fromEntries(EQUIP_SLOTS.map((s) => [s, null])),
      items: [],
      crystals: {},
    },
    key_items: [],
    world_flags: {},
    save_meta: { rev: 0, created_by: `f${tag}`, placeholder_player: true },
  };
}

// ---------- 驗證：v1.0 必填欄位 + v1.1 選填欄位 ----------
export function validate(d) {
  const e = [];
  const need = (ok, msg) => ok || e.push(msg);
  if (!isObj(d)) return ['not an object'];
  need(typeof d.schema_version === 'string', 'schema_version');
  const p = d.player;
  need(isObj(p), 'player');
  if (isObj(p)) {
    need(typeof p.handle === 'string', 'player.handle');
    need(isInt(p.level, 1, 150), 'player.level');
    for (const k of ['exp', 'hp', 'col']) need(isInt(p[k]), `player.${k}`);
    need(isInt(p.hp_max, 1), 'player.hp_max');
    need(['Green', 'Orange', 'Red'].includes(p.cursor_color), 'player.cursor_color');
  }
  const g = d.progression;
  need(isObj(g), 'progression');
  if (isObj(g)) {
    need(isInt(g.current_floor, 1, 100), 'progression.current_floor');
    for (const k of ['unlocked_floors', 'cleared_bosses'])
      need(Array.isArray(g[k]) && g[k].every((n) => isInt(n, 1, 100)), `progression.${k}`);
  }
  const inv = d.inventory;
  need(isObj(inv), 'inventory');
  if (isObj(inv)) {
    need(isObj(inv.equipped), 'inventory.equipped');
    need(isObj(inv.crystals), 'inventory.crystals');
    need(Array.isArray(inv.items), 'inventory.items');
    (inv.items || []).forEach((it, i) => {
      need(isObj(it) && typeof it.item_id === 'string' && isInt(it.qty, 1), `inventory.items[${i}]`);
      if (isObj(it) && 'category' in it) need(CATEGORIES.includes(it.category), `inventory.items[${i}].category`);
      for (const b of ['indestructible', 'key_item'])
        if (isObj(it) && b in it) need(typeof it[b] === 'boolean', `inventory.items[${i}].${b}`);
    });
  }
  need(isObj(d.world_flags) && Object.values(d.world_flags).every(isFlagValue), 'world_flags');
  if ('key_items' in d) {
    need(Array.isArray(d.key_items), 'key_items');
    (d.key_items || []).forEach((k, i) =>
      need(isObj(k) && typeof k.item_id === 'string' && k.qty === 1, `key_items[${i}]`));
  }
  return e;
}

// 把原始字串分類：empty / ok / readonly（主版本較新）/ unusable（壞掉）
export function inspect(raw) {
  if (raw == null) return { status: 'empty', doc: null };
  let doc;
  try { doc = JSON.parse(raw); } catch { return { status: 'unusable', reason: 'json', doc: null }; }
  const m = /^(\d+)\.(\d+)$/.exec(doc?.schema_version ?? '');
  if (!m) return { status: 'unusable', reason: 'schema_version', doc: null };
  if (Number(m[1]) > 1) return { status: 'readonly', reason: 'newer-major', doc };
  const errors = validate(doc);
  if (errors.length) return { status: 'unusable', reason: 'invalid', errors, doc: null };
  return { status: 'ok', doc };
}

// ---------- 讀取用的小工具（不需要開 session） ----------
export const getFlag = (doc, name) => doc?.world_flags?.[name];
// 第 n 層是否已解鎖：第 1 層永遠開放；或已在 unlocked_floors；或第 n−1 層 Boss 已打倒
export function isUnlocked(doc, n) {
  floorTag(n);
  if (n === 1) return true;
  const p = doc?.progression;
  return !!(p?.unlocked_floors?.includes(n) || p?.cleared_bosses?.includes(n - 1));
}
// 開發、試玩用：網址帶 ?dev=1 時略過解鎖檢查，而且整個 session 只讀不寫
export const devFromURL = (search = globalThis.location?.search ?? '') => new URLSearchParams(search).get('dev') === '1';
export function hasKeyItem(doc, id) {
  if (doc?.key_items?.some((k) => k.item_id === id)) return true;
  // 過渡期：舊樓層可能把關鍵物品放在 inventory.items
  return !!doc?.inventory?.items?.some((it) => it.item_id === id && it.qty >= 1);
}
export function itemsByTab(doc) {
  const tabs = { equipment: [], consumable: [], material: [], uncategorized: [], key: clone(doc?.key_items || []) };
  for (const it of doc?.inventory?.items || []) (tabs[it.category] || tabs.uncategorized).push(clone(it));
  tabs.crystals = clone(doc?.inventory?.crystals || {}); // 介面放在「消耗品」分頁
  return tabs;
}

// ---------- 寫入用的 Writer：只開放本層可以做的事 ----------
function makeWriter(doc, me, floor, log) {
  const ownFlag = `flag_${me}_`;
  const ownWorld = `floor${me.slice(1)}_world`;
  const keyIds = () => new Set(doc.key_items.map((k) => k.item_id));
  const checkFlag = (name) => {
    if (!FLAG_RE.test(name)) throw new TypeError(`flag name must be flag_fNNN_snake_case: ${name}`);
    if (!name.startsWith(ownFlag)) throw new Error(`floor ${me} may only write ${ownFlag}*: ${name}`);
  };
  const w = {
    get: () => clone(doc),
    flag: (name) => doc.world_flags[name],
    setFlag(name, value) {
      checkFlag(name);
      if (!isFlagValue(value)) throw new TypeError(`flag value must be boolean, string or finite number: ${name}`);
      doc.world_flags[name] = value;
    },
    clearFlag(name) { checkFlag(name); delete doc.world_flags[name]; },
    world: () => clone(doc[ownWorld]),
    setWorld(obj) {
      if (!isObj(obj)) throw new TypeError('floor world state must be an object');
      doc[ownWorld] = clone(obj);
    },
    hasKeyItem: (id) => hasKeyItem(doc, id),
    count(id) { return doc.inventory.items.filter((it) => it.item_id === id).reduce((n, it) => n + it.qty, 0); },
    addItem(item_id, qty = 1, extra = {}) {
      if (!isInt(qty, 1)) throw new RangeError('qty');
      if (keyIds().has(item_id) || extra.key_item === true) throw new Error(`${item_id} is a key item; use addKeyItem`);
      if ('category' in extra && !CATEGORIES.includes(extra.category)) throw new TypeError(`category: ${extra.category}`);
      const unique = 'durability' in extra || 'enhance_level' in extra;
      const stack = !unique && doc.inventory.items.find((it) =>
        it.item_id === item_id && !('durability' in it) && !('enhance_level' in it));
      if (stack) {
        stack.qty += qty;
        for (const [k, v] of Object.entries(extra)) if (!(k in stack)) stack[k] = v; // 只補缺的欄位
      } else doc.inventory.items.push({ item_id, qty, ...clone(extra) });
    },
    removeItem(item_id, qty = 1) {
      // 只有關鍵物品（在 key_items[]，或舊資料在 items 裡標了 key_item: true）不能賣、丟、合成。
      // indestructible 只表示沒有耐久（#315），不影響能不能用掉或賣掉。
      if (keyIds().has(item_id) || doc.inventory.items.some((it) => it.item_id === item_id && it.key_item === true))
        throw new Error(`${item_id} is a key item and cannot be sold, dropped or destroyed`);
      if (w.count(item_id) < qty) return false;
      let left = qty;
      const items = doc.inventory.items;
      for (let i = items.length - 1; i >= 0 && left > 0; i--) {
        if (items[i].item_id !== item_id) continue;
        const take = Math.min(left, items[i].qty);
        items[i].qty -= take; left -= take;
        if (items[i].qty === 0) items.splice(i, 1);
      }
      return true;
    },
    addKeyItem({ item_id, name_zh, name_en }) {
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (keyIds().has(item_id)) return false;
      // 過渡期：若舊存檔把它放在 items，搬一個過來
      const i = doc.inventory.items.findIndex((it) => it.item_id === item_id);
      if (i >= 0 && --doc.inventory.items[i].qty === 0) doc.inventory.items.splice(i, 1);
      const entry = { item_id, qty: 1, from_floor: floor, obtained_at_iso: new Date().toISOString() };
      if (name_zh) entry.name_zh = name_zh;
      if (name_en) entry.name_en = name_en;
      doc.key_items.push(entry);
      return true;
    },
    // 只給劇情腳本用（例如交給 NPC）；介面上永遠沒有丟棄、販售按鈕
    removeKeyItem(item_id, { reason } = {}) {
      if (typeof reason !== 'string' || !reason.trim()) throw new Error('removeKeyItem needs a story reason');
      const i = doc.key_items.findIndex((k) => k.item_id === item_id);
      if (i < 0) return false;
      doc.key_items.splice(i, 1);
      log.push(item_id);
      const m = doc.save_meta;
      m.key_item_log = [...(m.key_item_log || []), { item_id, by: me, reason, at: new Date().toISOString() }].slice(-50);
      return true;
    },
    equip(slot, item_id) {
      if (!EQUIP_SLOTS.includes(slot)) throw new TypeError(`slot: ${slot}`);
      doc.inventory.equipped[slot] = item_id ?? null;
    },
    addCrystals(kind, delta) {
      if (!CRYSTALS.includes(kind)) throw new TypeError(`crystal: ${kind}`);
      const n = (doc.inventory.crystals[kind] ?? 0) + delta;
      if (!isInt(n)) return false;
      doc.inventory.crystals[kind] = n;
      return true;
    },
    setPlayer(partial) {
      const allowed = ['handle', 'level', 'exp', 'hp', 'hp_max', 'col', 'cursor_color', 'guild_id', 'skill_slots'];
      for (const [k, v] of Object.entries(partial)) {
        if (!allowed.includes(k)) throw new Error(`player.${k} is not writable`);
        doc.player[k] = clone(v);
      }
      if ('level' in partial || 'hp_max' in partial) doc.save_meta.placeholder_player = false;
    },
    // 只記錄目前所在樓層，不解鎖；要擋的層請先查 isUnlocked()
    enterFloor() { doc.progression.current_floor = floor; },
    clearBoss() {
      if (!doc.progression.cleared_bosses.includes(floor)) doc.progression.cleared_bosses.push(floor);
      if (floor < 100 && !doc.progression.unlocked_floors.includes(floor + 1)) doc.progression.unlocked_floors.push(floor + 1);
    },
  };
  return w;
}

// 舊鍵比共用存檔新時：以共用存檔為底，只採用 LEGACY_WRITERS 會寫的部分。
// 關鍵物品、別層的旗標和 floorNNN_world 一律保留共用存檔的版本，舊快照蓋不掉。
export function mergeLegacy(shared, leg, writers = LEGACY_WRITERS) {
  const doc = clone(shared);
  const keyIds = new Set((doc.key_items || []).map((k) => k.item_id));
  if (isObj(leg.player)) doc.player = { ...doc.player, ...clone(leg.player) };
  if (isObj(leg.inventory)) {
    doc.inventory = clone(leg.inventory);
    if (Array.isArray(doc.inventory.items)) doc.inventory.items = doc.inventory.items.filter((it) => !keyIds.has(it?.item_id));
  }
  const p = leg.progression;
  const g = doc.progression;
  if (isObj(p) && isObj(g)) {
    if (isInt(p.current_floor, 1, 100)) g.current_floor = p.current_floor;
    for (const k of ['unlocked_floors', 'cleared_bosses', 'last_attack_bonuses'])
      if (Array.isArray(p[k])) g[k] = [...new Set([...(Array.isArray(g[k]) ? g[k] : []), ...p[k]])];
  }
  for (const w of writers) {
    for (const [k, v] of Object.entries(isObj(leg.world_flags) ? leg.world_flags : {}))
      if (k.startsWith(`flag_${w}_`)) doc.world_flags[k] = v;
    const world = `floor${w.slice(1)}_world`;
    if (isObj(leg[world])) doc[world] = clone(leg[world]);
  }
  doc.saved_at_iso = leg.saved_at_iso;
  return doc;
}

// 寫回前的防線：別層的東西有沒有被動到
export function checkInvariants(before, after, me, removedKeys = []) {
  const bad = [];
  const ownFlag = `flag_${me}_`;
  const ownWorld = `floor${me.slice(1)}_world`;
  for (const [k, v] of Object.entries(before.world_flags))
    if (!k.startsWith(ownFlag) && !same(after.world_flags[k], v)) bad.push(`world_flags.${k}`);
  for (const k of Object.keys(after.world_flags))
    if (!k.startsWith(ownFlag) && !(k in before.world_flags)) bad.push(`world_flags.${k} (added)`);
  for (const k of Object.keys(before))
    if (!(k in after)) bad.push(`${k} (removed)`);
    else if (WORLD_RE.test(k) && k !== ownWorld && !same(before[k], after[k])) bad.push(k);
  for (const kit of before.key_items || [])
    if (!removedKeys.includes(kit.item_id) && !after.key_items.some((k) => k.item_id === kit.item_id))
      bad.push(`key_items.${kit.item_id}`);
  return bad;
}

// ---------- 儲存後端 ----------
// 介面：read(key) → 字串或 null；update(fn, key) → fn(目前字串) 回傳 {puts:[[key, 字串]], result}，原子執行
export function memoryAdapter(map = new Map()) {
  return {
    map,
    async read(key = SLOT) { return map.get(key) ?? null; },
    async update(fn, key = SLOT) {
      const out = fn(map.get(key) ?? null);
      for (const [k, v] of out?.puts || []) map.set(k, v);
      return out?.result;
    },
  };
}

export function idbAdapter({ indexedDB = globalThis.indexedDB, name = DB_NAME } = {}) {
  let dbp;
  const db = () => (dbp ||= new Promise((res, rej) => {
    if (!indexedDB) throw new Error('IndexedDB is not available');
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  return {
    open: db,
    async read(key = SLOT) {
      const d = await db();
      return new Promise((res, rej) => {
        const q = d.transaction(STORE).objectStore(STORE).get(key);
        q.onsuccess = () => res(q.result ?? null);
        q.onerror = () => rej(q.error);
      });
    },
    async update(fn, key = SLOT) {
      const d = await db();
      return new Promise((res, rej) => {
        const tx = d.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        let out, err;
        const q = st.get(key);
        q.onsuccess = () => {
          try { out = fn(q.result ?? null); } catch (e) { err = e; tx.abort(); return; }
          for (const [k, v] of out?.puts || []) st.put(v, k);
        };
        tx.oncomplete = () => res(out?.result);
        tx.onabort = tx.onerror = () => rej(err || tx.error || new Error('transaction aborted'));
      });
    },
  };
}

// 備用後端：直接存在 localStorage['sao_save_state']（IndexedDB 不能用時），API 不變
export function localStorageAdapter(ls = globalThis.localStorage, mainKey = LEGACY_KEY) {
  const k = (key) => (key === SLOT ? mainKey : `${mainKey}.${key}`);
  return {
    async read(key = SLOT) { return ls.getItem(k(key)); },
    async update(fn, key = SLOT) {
      const out = fn(ls.getItem(k(key)));
      for (const [kk, v] of out?.puts || []) ls.setItem(k(kk), v);
      return out?.result;
    },
  };
}

// ---------- Session ----------
// openSave({ floor: 80 })：預設 IndexedDB；IndexedDB 開不了（例如部分私密模式）時改用 localStorage，
// 再不行就只存在記憶體裡（遊戲照玩，關掉分頁就沒了；backend() 會回報 'memory'）。
// 過渡期 legacy 指向 localStorage：共用存檔是空的就匯入舊鍵 sao_save_state；舊鍵較新時用 mergeLegacy 合併；
// 每次寫入都同步一份回舊鍵。LEGACY_MIRROR 改成 false 後不再同步、不再回讀。
export function openSave({ floor, adapter, legacy = globalThis.localStorage, readOnly = false, handle, channel, storage = globalThis.navigator?.storage, dev = devFromURL(), indexedDB = globalThis.indexedDB, mirror = LEGACY_MIRROR } = {}) {
  let askedPersist = false;
  if (dev) readOnly = true;
  const me = `f${floorTag(floor)}`;
  let store = adapter || null;
  let backend = adapter ? 'custom' : null;
  let ready;
  const lsWorks = (ls) => { try { ls.setItem(`${LEGACY_KEY}.probe`, '1'); ls.removeItem(`${LEGACY_KEY}.probe`); return true; } catch { return false; } };
  const S = () => (ready ||= (async () => {
    if (store) return store;
    try {
      const idb = idbAdapter({ indexedDB });
      await idb.open();
      store = idb; backend = 'indexeddb';
    } catch {
      if (legacy && lsWorks(legacy)) { store = localStorageAdapter(legacy); backend = 'localStorage'; }
      else { store = memoryAdapter(); backend = 'memory'; }
    }
    return store;
  })());
  const ownChannel = channel === undefined && typeof BroadcastChannel === 'function';
  let bc = ownChannel ? new BroadcastChannel('aincrad-save') : channel;
  const legacyRaw = () => { try { return legacy?.getItem(LEGACY_KEY) ?? null; } catch { return null; } };
  const playerId = () => { try { return legacy?.getItem('sao_player_id') || 'PLAYER'; } catch { return 'PLAYER'; } };
  const newer = (a, b) => String(a?.saved_at_iso ?? '') > String(b?.saved_at_iso ?? '');

  // 決定這次的基準存檔（純函式，在交易裡執行）
  function pick(raw) {
    const cur = inspect(raw);
    if (!legacy || (cur.status !== 'empty' && !mirror)) return cur;
    const leg = inspect(legacyRaw());
    if (leg.status !== 'ok') return cur;
    if (cur.status === 'empty') {
      const doc = leg.doc;
      doc.save_meta = { ...(isObj(doc.save_meta) ? doc.save_meta : {}), migrated_from: `localStorage:${LEGACY_KEY}` };
      return { status: 'ok', doc, from: 'legacy' };
    }
    if (cur.status === 'ok' && newer(leg.doc, cur.doc)) return { status: 'ok', doc: mergeLegacy(cur.doc, leg.doc), from: 'legacy-merge' };
    return cur;
  }

  const api = {
    floor, me,
    dev,
    // 要不要擋玩家進入，由各層自己決定；dev 模式一律回 true
    async isUnlocked(n = floor) {
      if (dev) return true;
      const { doc } = await api.load();
      return isUnlocked(doc, n);
    },
    // 實際用的儲存位置：'indexeddb'、'localStorage'、'memory'（不會保存）或 'custom'
    async backend() { await S(); return backend; },
    async load() {
      const raw = await (await S()).read();
      const r = pick(raw);
      return { status: r.status, reason: r.reason, doc: clone(r.doc), backend };
    },
    // 結果一律是物件：成功 { ok: true, status: 'ok', value, doc }；
    // 不寫入時 { ok: false, status, reason }，status 是 'readonly'、'unusable' 或 'rejected'（寫了不該寫的、驗證不過）。
    // 被拒絕的寫入一個位元組都不寫；儲存裝置本身出錯（例如空間不足）才會丟出例外。
    async patch(fn) {
      if (readOnly) return { ok: false, status: 'readonly', reason: 'session' };
      const result = await (await S()).update((raw) => {
        const base = pick(raw);
        if (base.status === 'unusable' || base.status === 'readonly') return { result: { ok: false, status: base.status, reason: base.reason } };
        const before = base.doc || createDefault(floor, handle || playerId());
        const doc = clone(before);
        doc.key_items = Array.isArray(doc.key_items) ? doc.key_items : [];
        doc.save_meta = isObj(doc.save_meta) ? doc.save_meta : {};
        const removed = [];
        let value;
        try {
          value = fn(makeWriter(doc, me, floor, removed));
          if (typeof value?.then === 'function') throw new TypeError('patch callback must be synchronous (IndexedDB transaction)');
          const bad = checkInvariants({ ...before, key_items: before.key_items || [] }, doc, me, removed);
          if (bad.length) throw new Error(`save guard: ${bad.join(', ')}`);
          const errors = validate(doc);
          if (errors.length) throw new Error(`save invalid: ${errors.join(', ')}`);
        } catch (e) {
          return { result: { ok: false, status: 'rejected', reason: String(e?.message ?? e) } };
        }
        doc.saved_at_iso = new Date().toISOString();
        doc.save_meta.rev = (doc.save_meta.rev ?? 0) + 1;
        doc.save_meta.written_by = me;
        // 版本字串只升不降：讀到 1.3 就保留 1.3
        if (Number(doc.schema_version.split('.')[1]) < Number(WRITE_VERSION.split('.')[1])) doc.schema_version = WRITE_VERSION;
        const text = JSON.stringify(doc);
        return { puts: [[SLOT, text]], result: { ok: true, status: 'ok', value, doc, text, created: !base.doc } };
      });
      if (result.ok) {
        if (legacy && mirror && backend !== 'localStorage') { try { legacy.setItem(LEGACY_KEY, result.text); } catch { /* 過渡期鏡像失敗不擋遊戲 */ } }
        bc?.postMessage({ rev: result.doc.save_meta.rev, by: me });
        // 第一次成功寫入後，請瀏覽器不要在空間不足時自動清掉（被拒絕也照常玩，不提示）
        if (!askedPersist && typeof storage?.persist === 'function') {
          askedPersist = true;
          try { Promise.resolve(storage.persist()).catch(() => {}); } catch { /* 不支援就算了 */ }
        }
        delete result.text;
        result.doc = clone(result.doc);
      }
      return result;
    },
    // 玩家明確選擇「放棄損壞的存檔、重新開始」或「匯入 .sao.json」時才用；舊內容留在隔離區
    async replace(rawOrNull, { confirmed } = {}) {
      if (readOnly || confirmed !== true) return { ok: false, reason: 'needs player confirmation' };
      const next = rawOrNull == null ? createDefault(floor, handle || playerId()) : inspect(rawOrNull);
      const doc = rawOrNull == null ? next : next.doc;
      if (rawOrNull != null && next.status !== 'ok') return { ok: false, reason: next.reason };
      // 換成現在的時間，舊鍵裡較晚的時間才不會在下次讀取時把匯入的備份蓋回去
      doc.saved_at_iso = new Date().toISOString();
      const text = JSON.stringify(doc);
      const r = await (await S()).update((raw) => {
        const puts = [[SLOT, text]];
        if (raw != null) puts.push([`quarantine-${Date.now()}`, raw]);
        return { puts, result: { ok: true, quarantined: raw != null } };
      });
      if (legacy && mirror && backend !== 'localStorage') { try { legacy.setItem(LEGACY_KEY, text); } catch { /* 同上 */ } }
      bc?.postMessage({ rev: doc.save_meta?.rev ?? 0, by: me, replaced: true });
      return r;
    },
    async exportJSON() { return (await S()).read(); },
    // 備份提醒用：上次匯出時的 rev 和時間；要不要提醒、何時提醒由各層決定（RFC §2.7）
    async backupStatus() {
      const st = await S();
      const [raw, last] = await Promise.all([st.read(), st.read(EXPORT_KEY)]);
      const r = inspect(raw);
      const rev = r.doc?.save_meta?.rev ?? 0;
      let exp = null;
      try { exp = last ? JSON.parse(last) : null; } catch { exp = null; }
      return { rev, exported_rev: exp?.rev ?? null, exported_at: exp?.at ?? null, changed_since_export: r.status === 'ok' && rev !== (exp?.rev ?? null) };
    },
    // 下載 .sao.json 備份；匯入走 replace(text, { confirmed: true })
    async exportFile({ filename, document = globalThis.document, URL: U = globalThis.URL, Blob: B = globalThis.Blob } = {}) {
      const st = await S();
      const raw = await st.read();
      if (raw == null) return { ok: false, reason: 'empty' };
      const name = filename || `aincrad-save-${new Date().toISOString().slice(0, 10)}.sao.json`;
      const url = U.createObjectURL(new B([raw], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => U.revokeObjectURL(url), 0);
      const rev = inspect(raw).doc?.save_meta?.rev ?? 0;
      // 只記在旁邊的鍵，不改存檔本身
      if (!readOnly) try { await st.update(() => ({ puts: [[EXPORT_KEY, JSON.stringify({ rev, at: new Date().toISOString() })]] }), EXPORT_KEY); } catch { /* 記不到也不影響下載 */ }
      return { ok: true, filename: name, bytes: raw.length };
    },
    // 匯入 .sao.json（<input type=file> 的 File 或 Blob）。先讓玩家確認，舊存檔會留在隔離區
    async importFile(file, { confirmed } = {}) {
      if (confirmed !== true) return { ok: false, reason: 'needs player confirmation' };
      if (!file || typeof file.text !== 'function') return { ok: false, reason: 'not a file' };
      if (file.size > MAX_IMPORT_BYTES) return { ok: false, reason: 'too large' };
      return api.replace(await file.text(), { confirmed: true });
    },
    onChange(cb) { if (!bc) return () => {}; const c = bc; const h = (e) => cb(e.data); c.addEventListener('message', h); return () => c.removeEventListener('message', h); },
    // 樓層卸載時呼叫：關掉本模組自己開的 BroadcastChannel（樓層自己傳進來的 channel 不動）
    close() { if (ownChannel) bc?.close(); bc = null; },
  };
  return api;
}
