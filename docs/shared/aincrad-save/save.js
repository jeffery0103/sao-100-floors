// aincrad-save：F001–F099 共用存檔與背包層（依 #386 定案實作）
// AI-assisted（Claude Code），經 jeffery0103 校閱。純 ES module，無相依套件，瀏覽器與 Node 18+ 皆可執行。
//
// 原則：
// 1. 寫入前一律重新讀取最新存檔，在同一個交易裡改完寫回（IndexedDB 為原子交易）。
// 2. 每層只改自己的東西：自己的 flag_fNNN_*、自己的 floorNNN_world、這次新增或移除的物品。
// 3. 看不懂的欄位、別層的旗標和資料原樣保留，不刪、不重排。
// 4. 存檔無法解析或版本太新時，不寫入，交由玩家決定。
// 5. 舊鍵 sao_save_state 單向匯入、單向鏡像：只在共用存檔是空的時匯入一次，之後只往舊鍵寫，絕不回讀。
// 6. 旗標只由所屬樓層寫入（flag_fNNN_* 單一 owner，與 the-seed RFC-0002 的共用旗標規則相同），其他樓層只能讀。

export const WRITE_VERSION = '1.0'; // v1.1 欄位全是選填，v1.0 驗證器也會通過；版本字串何時改由站長決定
export const DB_NAME = 'aincrad-save';
export const STORE = 'saves';
export const SLOT = 'main';
export const LEGACY_KEY = 'sao_save_state';
export const EXPORT_KEY = 'last-export';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const REVOKE_DELAY_MS = 60000; // 下載網址延後撤銷，大檔下載才讀得完
export const CATEGORIES = ['equipment', 'consumable', 'material'];
// addKeyItem 帶 category 時，extra 只接受這些物品欄位
const KEY_ITEM_EXTRA = ['indestructible', 'durability', 'enhance_level', 'crafted_by'];
// 停止鏡像的開關：第 15 層改用本模組、實機驗證後，由站長在這裡改成 false（全站一起停）。
// false 時不再寫回舊鍵；共用存檔是空的時仍會從舊鍵匯入一次。
export const LEGACY_MIRROR = true;
// IndexedDB 不能用時給玩家看的提示（樓層自己決定怎麼顯示）
export const STORAGE_NOTICE = {
  zh: '這個瀏覽器目前無法保存進度（可能是私密瀏覽或儲存空間不足）。可以繼續遊玩，但關閉分頁後進度會消失；需要的話請先匯出備份。',
  en: 'This browser cannot save your progress right now (private browsing or storage full). You can keep playing, but progress is lost when the tab closes; export a backup if you need one.',
};
// 舊鍵暫時讀不到時給玩家看的提示（正式主檔本身沒問題，所以不降級、不開臨時存檔）
export const LEGACY_NOTICE = {
  zh: '暫時讀不到舊存檔。為了保留原進度，目前沒有建立新存檔。請稍後重試。',
  en: 'Your older save cannot be read right now. To keep that progress safe, no new save was created. Please try again later.',
};
// 暫存模式（startTemp）給玩家看的提示：舊存檔讀不到，玩家選擇先用暫存存檔玩
export const TEMP_NOTICE = {
  zh: '目前是暫存進度：舊存檔暫時讀不到，所以這份進度不會保存，關閉或重新整理分頁後就會消失，也沒有動到舊存檔。請用匯出備份保存進度。',
  en: 'This is temporary progress: your older save cannot be read right now, so this progress is not saved and is lost when the tab is closed or reloaded. Your older save was not touched. Export a backup to keep it.',
};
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
// systems/CORE_MECHANICS_SPEC.md §2 (#444)
export const hpMax = (lv) => Math.round(342 + (lv - 1) * 128.356 + Math.pow(lv - 1, 1.52) * 5.8);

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

// ---------- 驗證：對照 systems/save-schema.json 的每個已定義欄位 ----------
// 不認得的欄位照樣保留；已定義的欄位（必填或選填）都要符合型別和範圍。
// 例外：schema_version 接受任何 1.x（較新的次版本照常讀寫並保留字串），schema 本身只列 1.0、1.1。
const FLOOR_TAG_RE = /^f\d{3}$/;
const isStr = (v) => typeof v === 'string';
const isStrOrNull = (v) => v === null || typeof v === 'string';
const isArr = Array.isArray;
const isResume = (r) => isObj(r) && isInt(r.floor, 1, 100) && isStrOrNull(r.scene) && isStrOrNull(r.safe_point);
export function validate(d) {
  const e = [];
  const need = (ok, msg) => { if (!ok) e.push(msg); return ok; };
  const opt = (o, k, ok, msg) => { if (k in o) need(ok(o[k]), msg); };
  if (!isObj(d)) return ['not an object'];
  need(isStr(d.schema_version) && /^1\.\d+$/.test(d.schema_version), 'schema_version');
  opt(d, 'saved_at_iso', isStr, 'saved_at_iso');
  const p = d.player;
  if (need(isObj(p), 'player')) {
    need(isStr(p.handle), 'player.handle');
    need(isInt(p.level, 1, 150), 'player.level');
    for (const k of ['exp', 'hp', 'col']) need(isInt(p[k]), `player.${k}`);
    need(isInt(p.hp_max, 1), 'player.hp_max');
    need(['Green', 'Orange', 'Red'].includes(p.cursor_color), 'player.cursor_color');
    opt(p, 'guild_id', isStrOrNull, 'player.guild_id');
    if ('skill_slots' in p && need(isArr(p.skill_slots), 'player.skill_slots'))
      p.skill_slots.forEach((s, i) => need(isObj(s) && isStr(s.skill_id) && isInt(s.proficiency, 0, 1000), `player.skill_slots[${i}]`));
  }
  const g = d.progression;
  if (need(isObj(g), 'progression')) {
    need(isInt(g.current_floor, 1, 100), 'progression.current_floor');
    for (const k of ['unlocked_floors', 'cleared_bosses'])
      need(isArr(g[k]) && g[k].every((n) => isInt(n, 1, 100)), `progression.${k}`);
    opt(g, 'last_attack_bonuses', (v) => isArr(v) && v.every(isStr), 'progression.last_attack_bonuses');
    opt(g, 'resume', isResume, 'progression.resume');
  }
  const inv = d.inventory;
  if (need(isObj(inv), 'inventory')) {
    if (need(isObj(inv.equipped), 'inventory.equipped'))
      for (const s of EQUIP_SLOTS) opt(inv.equipped, s, isStrOrNull, `inventory.equipped.${s}`);
    if (need(isObj(inv.crystals), 'inventory.crystals'))
      for (const c of CRYSTALS) opt(inv.crystals, c, (v) => isInt(v), `inventory.crystals.${c}`);
    if (need(isArr(inv.items), 'inventory.items'))
      inv.items.forEach((it, i) => {
        const at = `inventory.items[${i}]`;
        if (!need(isObj(it) && isStr(it.item_id) && isInt(it.qty, 1), at)) return;
        opt(it, 'durability', (v) => isInt(v), `${at}.durability`);
        opt(it, 'enhance_level', (v) => isInt(v, 0, 15), `${at}.enhance_level`);
        opt(it, 'crafted_by', isStrOrNull, `${at}.crafted_by`);
        opt(it, 'category', (v) => CATEGORIES.includes(v), `${at}.category`);
        for (const k of ['name_zh', 'name_en']) opt(it, k, isStr, `${at}.${k}`);
        for (const k of ['indestructible', 'key_item']) opt(it, k, (v) => typeof v === 'boolean', `${at}.${k}`);
      });
  }
  need(isObj(d.world_flags) && Object.values(d.world_flags).every(isFlagValue), 'world_flags');
  if ('key_items' in d && need(isArr(d.key_items), 'key_items'))
    d.key_items.forEach((k, i) => {
      const at = `key_items[${i}]`;
      if (!need(isObj(k) && isStr(k.item_id) && k.qty === 1, at)) return;
      opt(k, 'from_floor', (v) => isInt(v, 1, 100), `${at}.from_floor`);
      for (const f of ['obtained_at_iso', 'name_zh', 'name_en']) opt(k, f, isStr, `${at}.${f}`);
    });
  if ('save_meta' in d && need(isObj(d.save_meta), 'save_meta')) {
    const m = d.save_meta;
    opt(m, 'rev', (v) => isInt(v), 'save_meta.rev');
    for (const k of ['created_by', 'written_by']) opt(m, k, (v) => isStr(v) && FLOOR_TAG_RE.test(v), `save_meta.${k}`);
    opt(m, 'placeholder_player', (v) => typeof v === 'boolean', 'save_meta.placeholder_player');
    for (const k of ['migrated_from', 'save_id', 'digest', 'legacy_digest']) opt(m, k, isStr, `save_meta.${k}`);
    if ('key_item_log' in m && need(isArr(m.key_item_log) && m.key_item_log.length <= 50, 'save_meta.key_item_log'))
      m.key_item_log.forEach((x, i) => need(isObj(x) && isStr(x.item_id) && isStr(x.by) && FLOOR_TAG_RE.test(x.by) && isStr(x.reason) && isStr(x.at), `save_meta.key_item_log[${i}]`));
  }
  for (const k of Object.keys(d)) if (WORLD_RE.test(k)) need(isObj(d[k]), k);
  return e;
}

// 把原始字串分類：empty / ok / readonly（主版本較新）/ unusable（壞掉）。不會丟例外
export function inspect(raw) {
  if (raw == null) return { status: 'empty', doc: null };
  let doc;
  try { doc = JSON.parse(raw); } catch { return { status: 'unusable', reason: 'json', doc: null }; }
  const m = isObj(doc) && isStr(doc.schema_version) ? /^(\d+)\.(\d+)$/.exec(doc.schema_version) : null;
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
// 沒有 key_item 欄位、也沒有分類的舊資料：來路不明，可能是劇情物品。有分類或有標記的不算
const isUntagged = (it) => !('key_item' in it) && !CATEGORIES.includes(it.category);
function legacyKeyIndex(items, id) {
  if (!Array.isArray(items)) return -1;
  const marked = items.findIndex((it) => it.item_id === id && it.key_item === true && it.qty >= 1);
  if (marked >= 0) return marked;
  return items.findIndex((it) => it.item_id === id && isUntagged(it) && it.qty >= 1);
}
export function hasKeyItem(doc, id) {
  if (doc?.key_items?.some((k) => k.item_id === id)) return true;
  // 過渡期：舊樓層可能把關鍵物品放在 inventory.items（標了 key_item: false、或已分類未標記的一般物品不算）
  return legacyKeyIndex(doc?.inventory?.items, id) >= 0;
}
// 建議的續玩位置：格式完整、而且記在存檔目前樓層的 resume 才算數；其他情況回 null
export function resumePoint(doc) {
  const p = doc?.progression;
  const r = p?.resume;
  if (!isResume(r) || r.floor !== p.current_floor) return null;
  return { floor: r.floor, scene: r.scene, safe_point: r.safe_point };
}
export function itemsByTab(doc) {
  const tabs = { equipment: [], consumable: [], material: [], uncategorized: [], key: clone(doc?.key_items || []) };
  for (const it of doc?.inventory?.items || []) {
    // 舊資料標了 key_item: true 又沒有分類 → 關鍵物品分頁；有分類的留在原分頁（畫面看 key_item 藏販售、丟棄）
    const home = tabs[it.category] ? it.category : it.key_item === true ? 'key' : 'uncategorized';
    tabs[home].push(clone(it));
  }
  tabs.crystals = clone(doc?.inventory?.crystals || {}); // 介面放在「消耗品」分頁
  return tabs;
}

// ---------- 寫入用的 Writer：只開放本層可以做的事 ----------
function makeWriter(doc, me, floor, log) {
  const ownFlag = `flag_${me}_`;
  const ownWorld = `floor${me.slice(1)}_world`;
  const keyIds = () => new Set(doc.key_items.map((k) => k.item_id));
  // 關鍵物品有兩個位置：最上層 key_items[]，或舊資料在 inventory.items 標了 key_item: true
  const isKey = (id) => keyIds().has(id) || doc.inventory.items.some((it) => it.item_id === id && it.key_item === true);
  // 穿在身上的東西是否還在：劇情物品（含還沒標記、沒分類的舊資料），或背包裡分類為裝備的同 ID 物品
  const wearable = (id) => hasKeyItem(doc, id) || doc.inventory.items.some((it) => it.item_id === id && it.category === 'equipment');
  // 移除物品後呼叫（was：移除前的 wearable）。最後一件沒了，或同 ID 完全沒了，就在同一次寫入裡卸下
  const unequipGone = (id, was) => {
    if (wearable(id) || (!was && doc.inventory.items.some((it) => it.item_id === id))) return;
    for (const slot of EQUIP_SLOTS) if (doc.inventory.equipped[slot] === id) doc.inventory.equipped[slot] = null;
  };
  const checkFlag = (name) => {
    if (!FLAG_RE.test(name)) throw new TypeError(`flag name must be flag_fNNN_snake_case: ${name}`);
    if (!name.startsWith(ownFlag)) throw new Error(`floor ${me} may only write ${ownFlag}*: ${name}`);
  };
  const addDelta = (key, delta) => {
    if (!Number.isInteger(delta)) throw new TypeError('delta must be an integer');
    const n = (doc.player[key] ?? 0) + delta;
    if (!isInt(n)) return false;
    doc.player[key] = n;
    return true;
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
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (!isInt(qty, 1)) throw new RangeError('qty must be a positive integer');
      if (!isObj(extra)) throw new TypeError('extra must be an object');
      // item_id、qty 只能用參數給；關鍵物品一律走 addKeyItem
      for (const k of ['item_id', 'qty']) if (k in extra) throw new Error(`extra.${k} is not allowed; pass it as an argument`);
      if ('key_item' in extra) throw new Error(`${item_id} is a key item; use addKeyItem`);
      if (isKey(item_id)) throw new Error(`${item_id} is a key item; use addKeyItem`);
      if ('category' in extra && !CATEGORIES.includes(extra.category)) throw new TypeError(`category: ${extra.category}`);
      const unique = 'durability' in extra || 'enhance_level' in extra;
      // 不併進沒標記也沒分類的舊資料：那可能是劇情物品，不能替它補分類或混進數量
      const stack = !unique && doc.inventory.items.find((it) =>
        it.item_id === item_id && !isUntagged(it) && !('durability' in it) && !('enhance_level' in it)
        && (!extra.category || !it.category || it.category === extra.category)); // 分類不同就分成兩筆
      if (stack) {
        stack.qty += qty;
        for (const [k, v] of Object.entries({ ...extra, key_item: false })) if (!(k in stack)) stack[k] = v; // 只補缺的欄位
      } else doc.inventory.items.push({ item_id, qty, ...clone(extra), key_item: false });
    },
    removeItem(item_id, qty = 1) {
      if (!isInt(qty, 1)) throw new RangeError('qty must be a positive integer');
      // 只有關鍵物品（在 key_items[]，或舊資料在 items 裡標了 key_item: true）不能賣、丟、合成。
      // indestructible 只表示沒有耐久（#315），不影響能不能用掉或賣掉。
      if (isKey(item_id))
        throw new Error(`${item_id} is a key item and cannot be sold, dropped or destroyed`);
      if (w.count(item_id) < qty) return false;
      const was = wearable(item_id);
      let left = qty;
      const items = doc.inventory.items;
      // 先扣一般物品；沒標記也沒分類的舊資料可能是劇情物品，最後才扣
      for (const legacy of [false, true]) for (let i = items.length - 1; i >= 0 && left > 0; i--) {
        if (items[i].item_id !== item_id || isUntagged(items[i]) !== legacy) continue;
        const take = Math.min(left, items[i].qty);
        items[i].qty -= take; left -= take;
        if (items[i].qty === 0) items.splice(i, 1);
      }
      unequipGone(item_id, was);
      return true;
    },
    // 只刪 inventory.items 的指定那一格（index 用同一個 patch 裡的 w.get() 取得）；不跨格扣
    removeItemAt(index, { item_id, qty = 1 } = {}) {
      if (!isInt(index, 0)) throw new TypeError('index must be a non-negative integer');
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (!isInt(qty, 1)) throw new TypeError('qty must be a positive integer');
      const it = doc.inventory.items[index];
      if (!it || it.item_id !== item_id) return false;
      // 同 ID 另有劇情物品時，明確是一般物品的那一格仍可移除
      if (it.key_item === true || (isUntagged(it) && isKey(item_id)))
        throw new Error(`${item_id} is a key item and cannot be sold, dropped or destroyed`);
      if (qty > it.qty) return false;
      const was = wearable(item_id);
      it.qty -= qty;
      if (it.qty === 0) doc.inventory.items.splice(index, 1);
      unequipGone(item_id, was);
      return true;
    },
    addKeyItem({ item_id, name_zh, name_en, category, ...extra }) {
      if (typeof item_id !== 'string' || !item_id) throw new TypeError('item_id');
      if (category !== undefined) {
        // 可裝備的劇情物品：放在 inventory.items，帶 category 與 key_item: true
        if (!CATEGORIES.includes(category)) throw new TypeError(`category: ${category}`);
        for (const k of Object.keys(extra))
          if (!KEY_ITEM_EXTRA.includes(k)) throw new Error(`extra.${k} is not allowed`);
        if (isKey(item_id)) return false; // 已有受保護的；同 ID 的一般物品不算
        const fields = { category, key_item: true, from_floor: floor, obtained_at_iso: new Date().toISOString(), ...clone(extra) };
        if (name_zh) fields.name_zh = name_zh;
        if (name_en) fields.name_en = name_en;
        // 過渡期的舊資料：取一件升級，保留原欄位（和不帶 category 時的搬移一致）
        const items = doc.inventory.items;
        const old = items[legacyKeyIndex(items, item_id)];
        if (!old) items.push({ item_id, qty: 1, ...fields });
        else if (old.qty === 1) Object.assign(old, fields);
        else {
          old.qty -= 1;
          items.push({ ...clone(old), qty: 1, ...fields });
        }
        return true;
      }
      if (keyIds().has(item_id)) return false;
      // 已有帶分類的關鍵物品時不搬動
      if (doc.inventory.items.some((it) => it.item_id === item_id && it.key_item === true && CATEGORIES.includes(it.category))) return false;
      // 過渡期：若舊存檔把它放在 items，搬一個過來（不碰一般物品）
      const i = legacyKeyIndex(doc.inventory.items, item_id);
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
      const was = wearable(item_id);
      if (i >= 0) {
        doc.key_items.splice(i, 1);
      } else {
        const items = doc.inventory.items;
        const j = legacyKeyIndex(items, item_id);
        if (j < 0) return false;
        if (--items[j].qty <= 0) items.splice(j, 1);
      }
      unequipGone(item_id, was);
      log.push(item_id);
      const m = doc.save_meta;
      m.key_item_log = [...(m.key_item_log || []), { item_id, by: me, reason, at: new Date().toISOString() }].slice(-50);
      return true;
    },
    equip(slot, item_id) {
      if (!EQUIP_SLOTS.includes(slot)) throw new TypeError(`slot: ${slot}`);
      if (item_id != null && typeof item_id !== 'string') throw new TypeError('equipped item_id must be a string or null');
      // 只能裝背包裡分類為 equipment 的物品；key_items[] 的項目不能裝
      if (item_id != null && !doc.inventory.items.some((it) => it.item_id === item_id && it.category === 'equipment')) return false;
      doc.inventory.equipped[slot] = item_id ?? null;
      return true;
    },
    addCrystals(kind, delta) {
      if (!CRYSTALS.includes(kind)) throw new TypeError(`crystal: ${kind}`);
      const n = (doc.inventory.crystals[kind] ?? 0) + delta;
      if (!isInt(n)) return false;
      doc.inventory.crystals[kind] = n;
      return true;
    },
    setPlayer(partial) {
      if (!isObj(partial)) throw new TypeError('setPlayer needs an object');
      const allowed = ['handle', 'level', 'exp', 'hp', 'hp_max', 'col', 'cursor_color', 'guild_id', 'skill_slots'];
      for (const [k, v] of Object.entries(partial)) {
        if (!allowed.includes(k)) throw new Error(`player.${k} is not writable`);
        doc.player[k] = clone(v);
      }
      if ('level' in partial || 'hp_max' in partial) doc.save_meta.placeholder_player = false;
    },
    // 差額寫法：兩層各自加減，不會互相蓋掉；結果超出 0～MAX_SAFE_INTEGER 不寫、回 false
    addCol(delta) { return addDelta('col', delta); },
    addExp(delta) { return addDelta('exp', delta); },
    // 只升不降；佔位存檔直接採用傳入的等級。只寫等級，不碰 hp、hp_max
    raiseLevel(lv) {
      if (!isInt(lv, 1, 150)) throw new TypeError('level must be an integer 1-150');
      const m = doc.save_meta;
      if (m.placeholder_player !== true && lv <= doc.player.level) return false;
      doc.player.level = lv;
      m.placeholder_player = false;
      return true;
    },
    // 依 skill_id 合併，熟練度取較大值（同 ID 的既有項目全部寫成同一值），新的接在後面；
    // 不合併或刪除既有項目，不檢查槽數上限。有改變才回 true
    mergeSkillSlots(slots) {
      if (!isArr(slots)) throw new TypeError('skill slots must be an array');
      for (const s of slots)
        if (!isObj(s) || typeof s.skill_id !== 'string' || !s.skill_id || !Number.isInteger(s.proficiency))
          throw new TypeError('each skill slot needs a non-empty skill_id and an integer proficiency');
      if (slots.some((s) => !isInt(s.proficiency, 0, 1000))) return false;
      const merged = clone(isArr(doc.player.skill_slots) ? doc.player.skill_slots : []);
      for (const s of slots) {
        const hits = merged.filter((x) => x.skill_id === s.skill_id);
        if (!hits.length) { merged.push({ ...clone(s) }); continue; }
        // 不是數字的熟練度（同一交易裡 setPlayer 寫出的缺值等）不列入比較
        const top = hits.reduce((m, x) => (Number.isFinite(x.proficiency) ? Math.max(m, x.proficiency) : m), s.proficiency);
        for (const x of hits) x.proficiency = top;
      }
      if (same(merged, doc.player.skill_slots)) return false;
      doc.player.skill_slots = merged;
      return true;
    },
    // 只記錄目前所在樓層，不解鎖；要擋的層請先查 isUnlocked()
    // 帶 scene 或 safePoint 時整個換掉 resume；都沒帶時保留本層的、清掉別層的
    enterFloor(at = {}) {
      if (!isObj(at)) throw new TypeError('enterFloor needs an object');
      const { scene, safePoint } = at;
      for (const [k, v] of Object.entries({ scene, safePoint }))
        if (v !== undefined && !isStrOrNull(v)) throw new TypeError(`enterFloor ${k} must be a string or null`);
      const g = doc.progression;
      g.current_floor = floor;
      if (scene !== undefined || safePoint !== undefined) g.resume = { floor, scene: scene ?? null, safe_point: safePoint ?? null };
      else if (g.resume && g.resume.floor !== floor) delete g.resume;
    },
    clearBoss() {
      if (!doc.progression.cleared_bosses.includes(floor)) doc.progression.cleared_bosses.push(floor);
      if (floor < 100 && !doc.progression.unlocked_floors.includes(floor + 1)) doc.progression.unlocked_floors.push(floor + 1);
    },
    addLastAttackBonus(id) {
      if (typeof id !== 'string' || !id) throw new TypeError('last attack bonus id must be a non-empty string');
      doc.progression.last_attack_bonuses ||= [];
      if (doc.progression.last_attack_bonuses.includes(id)) return false;
      doc.progression.last_attack_bonuses.push(id);
      return true;
    },
  };
  return w;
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
// durable：確定關掉分頁後內容還在。沒有標 true 的，隔離副本不一定留得住，所以不會換掉舊鍵裡別的進度（見 mirrorOut）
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
    r.onsuccess = () => {
      const d = r.result;
      // 別的分頁要升級資料庫：關掉這條連線，免得擋住新版。進行中的交易照常完成，之後的讀寫會出錯，走降級流程
      d.onversionchange = () => d.close();
      res(d);
    };
    r.onerror = () => rej(r.error);
  }));
  return {
    durable: true,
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

// 選用後端：存在 localStorage（例如沒有 IndexedDB 的測試環境），API 不變。
// 不能用舊鍵 sao_save_state 當主鍵：舊鍵只接受單向鏡像，模組不從它回讀。
// 只給單一分頁用：兩個分頁共用同一份主檔時，存檔可能少一筆，而且兩邊都回報成功。加 Web Locks 也擋不住，
// 因為後拿到鎖的分頁可能還讀到 localStorage 的舊內容（Chrome、Edge 實測）。
export function localStorageAdapter(ls = globalThis.localStorage, mainKey = `${DB_NAME}.${SLOT}`) {
  if (mainKey === LEGACY_KEY) throw new Error(`${LEGACY_KEY} is mirror-only; use another key`);
  const k = (key) => (key === SLOT ? mainKey : `${mainKey}.${key}`);
  return {
    durable: ls != null && ls === safeGet(() => globalThis.localStorage), // sessionStorage 或別的視窗的物件：分不出來，當成會消失
    async read(key = SLOT) { return ls.getItem(k(key)); },
    // 多個鍵不是原子交易：先寫隔離副本等旁鍵，主檔最後寫。旁鍵寫入失敗時主檔不變（可能留下一份多餘的隔離副本）
    async update(fn, key = SLOT) {
      const out = fn(ls.getItem(k(key)));
      const puts = out?.puts || [];
      for (const [kk, v] of puts) if (kk !== SLOT) ls.setItem(k(kk), v);
      for (const [kk, v] of puts) if (kk === SLOT) ls.setItem(k(kk), v);
      return out?.result;
    },
  };
}

// ---------- Session ----------
// openSave({ floor: 80 })：預設存在 IndexedDB。
//
// 舊鍵 sao_save_state（legacy 指向 localStorage）：
// - 只在「確認」正式主檔是空的時匯入一次。load() 會在同一個交易裡把匯入結果寫成主檔；patch() 則和第一次寫入一起寫。
// - 舊鍵存在但不能匯入（無法解析、版本太新、格式不合）時，load / patch 回報 readonly 或 unusable（source: 'legacy'），
//   不寫入、不鏡像，舊鍵原文不動；玩家確認後才能用 replace() 重新開始或匯入，舊鍵原文會先存進隔離區。
// - 沒有傳 legacy 時每次都重新取 globalThis.localStorage；取物件本身就被拒（例如封鎖 cookie）也算讀取例外，下次再試。
//   明確傳 legacy: null 才表示不用舊鍵。
// - 舊鍵讀取時丟例外（不是「沒有這個鍵」）時，不當成空的：主檔是空的就回報 unavailable，不建立正式主檔、不鏡像，等讀得到再說。
// - 之後每次成功寫入只往舊鍵鏡像（LEGACY_MIRROR），絕不回讀。鏡像前先看舊鍵：內容和自帶的摘要相符，
//   就是本模組寫的；不相符、也沒有納入過主檔，就是還沒改用模組的樓層存的進度，不蓋掉。玩家確認 replace() 時，先存進隔離區再換掉。
//   要換掉的內容和剛換下的主檔不同時（例如鏡像落後），也先存進隔離區，存不進去就保留。
//
// 儲存裝置出問題（IndexedDB 打不開、讀寫出錯、空間不足）時降級，並呼叫一次 onStorageIssue({ backend, reason, notice })：
// - 降級後一律不讀舊鍵、不鏡像、不廣播：另一個分頁可能已經寫了更新的進度，這個分頁的內容只供自己繼續玩。
// - 之前讀到過主檔內容時，以那份內容為基準繼續（fallback 'memory' 存在記憶體，關掉分頁就沒了；'readonly' 之後都不寫）。
// - 沒有讀到過主檔時，不知道正式存檔裡有什麼：load() 回報 'unavailable'。
//   fallback 'memory' 時樓層仍可用 patch() 開一份臨時存檔（不會保存）。臨時進度由玩家用 exportFile / importFile 明確匯出、匯入。
// 樓層用 notice（STORAGE_NOTICE）提示玩家；storageStatus() 隨時可查。
// 舊鍵讀不到、玩家同意時，樓層可呼叫 startTemp() 改用記憶體暫存存檔（TEMP_NOTICE），不寫主檔、不碰舊鍵。
// 錯誤轉成文字；轉不成（沒有原型、getter 丟錯）時用 'unavailable'，本身絕不丟例外
const errText = (e) => {
  try { const t = String(e?.message ?? e ?? ''); if (t) return t; } catch { /* 轉不成文字 */ }
  try { return String(e?.name || 'unavailable'); } catch { return 'unavailable'; }
};
const safeGet = (get) => { try { return get() ?? null; } catch { return null; } };
// 簡單的內容指紋（FNV-1a），備份提醒用來分辨「匯出的那份」和「現在這份」
const utf8Bytes = (text) => {
  let n = 0;
  for (const ch of text) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
};
function digest(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}
// 64 位元、固定 16 字的摘要（cyrb53 的算法，留下全部位元）：用來認出舊鍵的內容，不是防竄改
function checksum(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [b, a].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}
// 存檔自帶摘要（save_meta.digest，不含摘要本身）。別的樓層改過任何一個值，內容就和摘要不符
function seal(doc) {
  delete doc.save_meta.digest;
  doc.save_meta.digest = checksum(JSON.stringify(doc));
  return JSON.stringify(doc);
}
function sealed(raw) {
  const doc = safeGet(() => JSON.parse(raw));
  const mark = doc?.save_meta?.digest;
  if (!mark) return false;
  delete doc.save_meta.digest;
  return mark === checksum(JSON.stringify(doc));
}
// 這份內容是不是同一份主檔（meta.save_id）寫的鏡像，而且沒被改過
const ownMirror = (raw, meta) => isStr(meta?.save_id) && sealed(raw) && JSON.parse(raw).save_meta.save_id === meta.save_id;
// 舊鍵的內容要不要更新：看起來是這份主檔的鏡像，或已經處理過（meta.legacy_digest）。
// 這兩個記號會跟著匯出檔和舊鍵的複本走，不能證明本機有那份內容，所以真正換掉之前仍要先保全（見 mirrorOut）
const replaceable = (raw, meta) => raw == null || ownMirror(raw, meta) || checksum(raw) === meta?.legacy_digest;

export function openSave(options = {}) {
  const { floor, adapter, handle, channel, mirror = LEGACY_MIRROR, fallback = 'memory', onStorageIssue } = options;
  // 讀全域物件可能丟例外（例如沒有同源權限的頁面）：用 safeGet 包起來；明確傳 null 表示不用
  // 舊鍵來源：明確傳入的物件在這裡固定下來（null = 不用舊鍵），之後改 options 也不影響這個 session；
  // 沒傳時每次重新取 globalThis.localStorage，取值丟例外就是「讀取例外」
  const suppliedLegacy = options.legacy;
  const legacyStore = () => (suppliedLegacy === undefined ? globalThis.localStorage : suppliedLegacy);
  const legacy = suppliedLegacy === undefined ? true : suppliedLegacy; // 只用來判斷「有沒有設定舊鍵」
  const storage = options.storage !== undefined ? options.storage : safeGet(() => globalThis.navigator?.storage);
  const indexedDB = options.indexedDB !== undefined ? options.indexedDB : safeGet(() => globalThis.indexedDB);
  const dev = options.dev !== undefined ? options.dev : safeGet(() => devFromURL()) === true;
  const readOnly = options.readOnly === true || dev;
  if (!['memory', 'readonly'].includes(fallback)) throw new TypeError(`fallback must be 'memory' or 'readonly': ${fallback}`);
  const me = `f${floorTag(floor)}`;
  let askedPersist = false;
  let store = adapter || null;
  let backend = adapter ? 'custom' : null;
  let degraded = false; // 是否已降級（獨立記錄，不靠錯誤訊息）；暫存模式也設成 true，借用它擋掉鏡像、廣播、舊鍵匯入
  let tempMode = false; // 暫存模式（startTemp）：記憶體裡的暫存存檔，完全不碰正式主檔和舊鍵
  let legacyBlocked = false; // 這個 session 是否遇過舊鍵讀不到（startTemp 的前置條件）
  const curNotice = () => (tempMode ? TEMP_NOTICE : STORAGE_NOTICE);
  let issue = null; // 降級原因（可能是空字串）
  // 正式主檔的可信快照：undefined = 還沒讀到過；null = 確認是空的；字串 = 最後一次讀到或寫入成功的內容
  let snap;
  let ready;
  const note = (raw) => { if (!degraded) snap = raw; };
  // 寫入目標：交易排入時記下來。formal = 正式後端；之後 session 降級也照這份判斷舊鍵和回報結果
  const target = () => ({ formal: !degraded, backend, temp: tempMode });
  const modeOf = (t) => ({ backend: t.backend, persistent: t.formal, ...(t.temp ? { temp: true } : {}), ...(t.formal ? {} : { notice: t.temp ? TEMP_NOTICE : STORAGE_NOTICE }) });
  // 暫存中的結果（不論成敗）都帶模式欄位
  const withTemp = (r) => ({ ...r, temp: true, backend: 'temp', persistent: false, notice: TEMP_NOTICE });
  // 開始執行時已在暫存模式，結果就帶模式欄位。執行途中不會切換：startTemp 和讀寫一起排隊
  const moded = (fn) => async (...args) => { const temp = tempMode; const r = await fn(...args); return temp ? withTemp(r) : r; };
  let seq = 0;
  // 隔離鍵：時間加上本 session 的流水號和亂數，同一毫秒連續替換、兩個分頁同時替換都不會互相蓋掉
  const quarantineKey = (prefix) => {
    const rnd = safeGet(() => globalThis.crypto?.randomUUID?.()) || Math.random().toString(36).slice(2);
    return `${prefix}-${Date.now()}-${++seq}-${rnd}`;
  };
  // 主檔的識別碼（save_meta.save_id，固定 16 字）：每份主檔各自產生，不沿用舊鍵或匯入檔帶來的
  const newSaveId = () => checksum(quarantineKey('save'));
  const degrade = (reason) => {
    if (degraded) return;
    issue = errText(reason); // 先算好原因再標記，標記之後的步驟不會被打斷
    degraded = true;
    store = memoryAdapter(new Map(typeof snap === 'string' ? [[SLOT, snap]] : []));
    backend = fallback === 'readonly' ? 'readonly' : 'memory';
    try { onStorageIssue?.({ backend, reason: issue, notice: STORAGE_NOTICE }); } catch { /* 樓層的提示出錯不擋遊戲 */ }
  };
  // 目前的後端（第一次呼叫時開 IndexedDB；降級後回傳記憶體後端）
  const S = async () => {
    await (ready ||= (async () => {
      if (store) return;
      try {
        const idb = idbAdapter({ indexedDB });
        await idb.open();
        store = idb; backend = 'indexeddb';
      } catch (e) {
        degrade(e);
      }
    })());
    return store;
  };
  // 讀主檔；儲存出錯就降級，改讀記憶體
  const readMain = async (key = SLOT) => {
    const st = await S();
    try {
      const raw = await st.read(key);
      if (key === SLOT) note(raw);
      return raw;
    } catch (e) {
      degrade(e);
      return store.read(key);
    }
  };
  let bc = null, ownChannel = false;
  if (channel !== undefined) bc = channel;
  else if (typeof BroadcastChannel === 'function') {
    try { bc = new BroadcastChannel('aincrad-save'); ownChannel = true; } catch { bc = null; }
  }
  const announce = (msg) => { if (!degraded) try { bc?.postMessage(msg); } catch { /* 頻道關了就算了 */ } };
  // 舊鍵三種情況：disabled（沒有給 legacy）、missing（沒有這個鍵）、error（讀取時丟例外）
  // 只有寫正式後端時才會呼叫（由呼叫端用 formal 把關）
  const readLegacy = () => {
    if (!legacy) return { kind: 'disabled', raw: null };
    try {
      const ls = legacyStore();
      if (ls == null) return { kind: 'disabled', raw: null }; // 這個環境沒有 localStorage
      const raw = ls.getItem(LEGACY_KEY);
      return raw == null ? { kind: 'missing', raw: null } : { kind: 'found', raw };
    } catch (e) {
      return { kind: 'error', raw: null, reason: errText(e) };
    }
  };
  const playerId = (formal = !degraded) => (legacy && (formal || !tempMode) && safeGet(() => legacyStore()?.getItem('sao_player_id'))) || 'PLAYER';
  let warned = false;
  // safe：這次交易剛換下的主檔原文，以及已經存進隔離區的舊鍵原文。舊鍵是別的內容時，先存一份到隔離區才換掉；存不進去就保留
  const mirrorOut = async (text, meta, safe) => {
    if (!legacy || !mirror || degraded || tempMode) return;
    const lr = readLegacy();
    if (lr.kind === 'error' || lr.kind === 'disabled') return;
    // 不確定留得住隔離副本的後端：舊鍵只有在就是剛換下的主檔、或已經匯入這份主檔時才更新，其他留在原處
    const stuck = !store.durable && lr.raw != null && !safe.includes(lr.raw) && checksum(lr.raw) !== meta?.legacy_digest;
    if (stuck || !replaceable(lr.raw, meta)) {
      if (!warned) console.warn(`[aincrad-save] ${LEGACY_KEY} 有這份共用存檔沒有納入的內容，保留不蓋掉；共用存檔已正常寫入`);
      warned = true;
      return;
    }
    if (store.durable && lr.raw != null && !safe.includes(lr.raw)) {
      const key = `quarantine-mirror-${checksum(lr.raw)}`; // 同一份內容用同一個鍵，重複保全不會越存越多
      try { await store.update((old) => (old === lr.raw ? {} : { puts: [[key, lr.raw]] }), key); } catch { return; }
      if (readLegacy().raw !== lr.raw) return; // 等待時別的分頁或樓層又寫了：保留最新的，下次再處理
    }
    try { legacyStore().setItem(LEGACY_KEY, text); } catch { /* 鏡像失敗不擋遊戲 */ }
  };
  const LEGACY_UNREADABLE = () => (legacyBlocked = true, { ok: false, status: 'unavailable', reason: 'legacy-unreadable', source: 'legacy', doc: null, notice: LEGACY_NOTICE });
  const RO = () => ({ ok: false, status: 'readonly', reason: 'storage', notice: STORAGE_NOTICE });
  const UNAVAILABLE = (reason = 'storage') => ({ ok: false, status: 'unavailable', reason, notice: STORAGE_NOTICE });

  // 決定這次的基準存檔（純函式，不丟例外，可以在交易裡執行）。
  // 只有在正式後端上確認主檔是空的時，才看舊鍵。
  function pick(raw, formal = !degraded) {
    const cur = inspect(raw);
    if (cur.status !== 'empty' || !formal) return cur;
    const lr = readLegacy();
    if (lr.kind === 'error') return LEGACY_UNREADABLE();
    if (lr.kind !== 'found') return cur;
    const leg = inspect(lr.raw);
    if (leg.status !== 'ok') return { status: leg.status, reason: leg.reason, source: 'legacy', doc: leg.status === 'readonly' ? leg.doc : null };
    const doc = leg.doc;
    doc.save_meta = { ...(isObj(doc.save_meta) ? doc.save_meta : {}), migrated_from: `localStorage:${LEGACY_KEY}`, save_id: newSaveId(), legacy_digest: checksum(lr.raw) };
    return { status: 'ok', doc, source: 'legacy' };
  }
  const view = (r, t = target()) => ({ status: r.status, reason: r.reason, source: r.source, doc: r.doc == null ? null : clone(r.doc), ...modeOf(t), ...(r.notice ? { notice: r.notice } : {}) });

  // patch 回呼：不丟例外，所有資料問題都變成結果物件；store.update 丟出來的一定是儲存問題
  const writeBody = (fn, formal) => (raw) => {
    note(raw);
    try {
      const base = pick(raw, formal);
      if (base.status === 'unusable' || base.status === 'readonly' || base.status === 'unavailable')
        return { result: { ok: false, status: base.status, reason: base.reason, source: base.source, ...(base.notice ? { notice: base.notice } : {}) } };
      const before = base.doc || createDefault(floor, handle || playerId(formal));
      const doc = clone(before);
      doc.key_items = Array.isArray(doc.key_items) ? doc.key_items : [];
      doc.save_meta = isObj(doc.save_meta) ? doc.save_meta : {};
      const removed = [];
      const value = fn(makeWriter(doc, me, floor, removed));
      if (typeof value?.then === 'function') {
        Promise.resolve(value).catch(() => {}); // 非同步回呼稍後的錯誤也吃掉，不變成未處理的拒絕
        throw new TypeError('patch callback must be synchronous (IndexedDB transaction)');
      }
      const bad = checkInvariants({ ...before, key_items: before.key_items || [] }, doc, me, removed);
      if (bad.length) throw new Error(`save guard: ${bad.join(', ')}`);
      doc.saved_at_iso = new Date().toISOString();
      doc.save_meta.rev = (isInt(doc.save_meta.rev) ? doc.save_meta.rev : 0) + 1;
      doc.save_meta.written_by = me;
      doc.save_meta.save_id ??= newSaveId();
      // 版本字串只升不降：讀到 1.3 就保留 1.3
      const minor = /^1\.(\d+)$/.exec(doc.schema_version)?.[1];
      if (minor == null || Number(minor) < Number(WRITE_VERSION.split('.')[1])) doc.schema_version = WRITE_VERSION;
      // 檢查的是最後真正要寫的內容（序列化後再讀回，含版本、修訂號；稀疏陣列等會在這裡現形）
      // 主檔是還沒有摘要的舊版寫的：舊鍵如果和它相同，就是當時的鏡像
      if (raw != null && !sealed(raw)) doc.save_meta.legacy_digest = checksum(raw);
      const text = seal(doc);
      const errors = validate(JSON.parse(text));
      if (errors.length) throw new Error(`save invalid: ${errors.join(', ')}`);
      return { puts: [[SLOT, text]], result: { ok: true, status: 'ok', value, doc, text, created: !base.doc || base.source === 'legacy' } };
    } catch (e) {
      return { result: { ok: false, status: 'rejected', reason: errText(e) } };
    }
  };

  const api = {
    floor, me,
    dev,
    // 要不要擋玩家進入，由各層自己決定；dev 模式一律回 true
    async isUnlocked(n = floor) {
      if (dev) return true;
      const { doc } = await api.load();
      return isUnlocked(doc, n);
    },
    // 儲存狀態：backend 是 'indexeddb'、'custom'、'memory'（不會保存）或 'readonly'；persistent 為 false 時要提示玩家
    async storageStatus() {
      await S();
      return { backend, persistent: !degraded, ...(tempMode ? { temp: true } : {}), reason: degraded ? issue : null, notice: degraded ? curNotice() : null };
    },
    // status：ok / empty / readonly（版本太新）/ unusable（壞掉）/ unavailable（儲存裝置出問題，又沒有可信的存檔內容）。
    // source: 'legacy' 表示內容或問題來自舊鍵。
    load: moded(async () => {
      const raw = await readMain();
      if (degraded && !tempMode && raw == null) return { ...view({ status: 'unavailable', reason: 'storage' }), notice: STORAGE_NOTICE };
      const r = pick(raw);
      // 確認主檔是空的、舊鍵可以匯入：這次就寫成主檔（同一個交易裡再確認一次主檔還是空的）。dev／唯讀不寫
      if (r.source === 'legacy' && r.status === 'ok' && !readOnly) {
        const text = seal(r.doc);
        const t = target();
        try {
          const done = await store.update((cur) => {
            note(cur);
            return cur == null ? { puts: [[SLOT, text]], result: true } : { result: false };
          });
          if (done) { note(text); return view(r, t); }
          return loadNow(); // 別的分頁剛好先寫了：重讀（已經輪到自己，不再排隊）
        } catch (e) {
          degrade(e);
          return { ...view({ status: 'unavailable', reason: 'storage' }), notice: STORAGE_NOTICE };
        }
      }
      return view(r);
    }),
    // 結果一律是物件，不丟例外：成功 { ok: true, status: 'ok', value, doc, persistent }；
    // 不寫入時 { ok: false, status, reason }，status 是 'readonly'、'unusable'、'rejected'（寫了不該寫的、驗證不過）或 'unavailable'。
    // 被拒絕的寫入一個位元組都不寫。回呼在一次 patch 裡最多執行一次：
    // 交易沒有成功提交時，降級並把同一份結果放進記憶體，不會再跑一次回呼。
    patch: moded(async (fn) => {
      if (readOnly) return { ok: false, status: 'readonly', reason: 'session' };
      if (typeof fn !== 'function') return { ok: false, status: 'rejected', reason: 'patch needs a function' };
      await S();
      if (backend === 'readonly') return RO();
      let ran = null;
      const runner = (formal) => {
        const body = writeBody(fn, formal);
        return (raw) => { const out = body(raw); ran = { raw, result: out.result }; return out; };
      };
      let wrote = target();
      const run = runner(wrote.formal);
      let result;
      try {
        result = await store.update(run);
      } catch (e) {
        if (degraded) return UNAVAILABLE(errText(e)); // 記憶體後端不會出錯；真的出錯也不丟例外
        if (ran) note(ran.raw); // 回呼讀到的是正式主檔的內容，可以當基準
        degrade(e);
        if (backend === 'readonly') return RO();
        wrote = target(); // 改寫記憶體
        if (ran) {
          result = ran.result;
          if (result.ok) await store.update(() => ({ puts: [[SLOT, result.text]] }));
        } else {
          result = await store.update(runner(false)); // 回呼還沒跑過
        }
      }
      if (result.ok) {
        note(result.text);
        Object.assign(result, modeOf(wrote));
        await mirrorOut(result.text, result.doc.save_meta, [ran.raw]);
        announce({ rev: result.doc.save_meta.rev, by: me });
        // 第一次成功寫入後，請瀏覽器不要在空間不足時自動清掉（被拒絕也照常玩，不提示）
        if (!degraded && !askedPersist && typeof storage?.persist === 'function') {
          askedPersist = true;
          try { Promise.resolve(storage.persist()).catch(() => {}); } catch { /* 不支援就算了 */ }
        }
        delete result.text;
        result.doc = clone(result.doc);
      }
      return result;
    }),
    // 玩家明確選擇「放棄損壞的存檔、重新開始」或「匯入 .sao.json」時才用。
    // 舊主檔（以及還沒匯入、即將被鏡像蓋掉的舊鍵原文）和新內容在同一個交易裡存進隔離區；交易失敗就什麼都不改，回報失敗。
    replace: moded(async (rawOrNull, { confirmed } = {}) => {
      if (readOnly) return { ok: false, status: 'readonly', reason: 'session' };
      if (confirmed !== true) return { ok: false, status: 'rejected', reason: 'needs player confirmation' };
      await S();
      if (backend === 'readonly') return RO();
      let doc;
      if (rawOrNull == null) doc = createDefault(floor, handle || playerId());
      else {
        const next = inspect(rawOrNull);
        if (next.status !== 'ok') return { ok: false, status: next.status === 'readonly' ? 'readonly' : 'unusable', reason: next.reason };
        doc = next.doc;
      }
      doc.saved_at_iso = new Date().toISOString();
      doc.save_meta = isObj(doc.save_meta) ? doc.save_meta : {};
      // 匯入檔的識別碼和舊鍵處理紀錄屬於匯出它的那份主檔，在這裡不算數
      doc.save_meta.save_id = newSaveId();
      delete doc.save_meta.legacy_digest;
      let text = seal(doc);
      const wrote = target();
      let r, safe = [];
      try {
        r = await store.update((raw) => {
          note(raw);
          // 隔離副本放在主檔前面（localStorage 後端依這個順序寫，旁鍵失敗時主檔不變）
          const puts = [];
          const temp = wrote.formal && !store.durable; // 副本不一定留得住：舊鍵留著，新主檔也不記成處理過
          safe = temp ? [] : [raw];
          // 舊鍵原文：需要時存進隔離區，並在新主檔記下它已經可以換掉
          const keep = (old, copy) => {
            if (copy) puts.push([quarantineKey('quarantine-legacy'), old]);
            if (temp) return;
            safe.push(old);
            doc.save_meta.legacy_digest = checksum(old);
            text = seal(doc);
          };
          if (raw != null) {
            puts.push([quarantineKey('quarantine'), raw]);
            const cur = inspect(raw);
            if (cur.status === 'ok' && !temp) {
              // 主檔是好的、已經隔離：它寫過的鏡像和處理過的舊鍵都可以換掉，沿用識別碼和紀錄
              const m = isObj(cur.doc.save_meta) ? cur.doc.save_meta : {};
              if (m.save_id) doc.save_meta.save_id = m.save_id;
              const known = sealed(raw) ? m.legacy_digest : checksum(raw);
              if (known) doc.save_meta.legacy_digest = known;
              text = seal(doc);
            }
            // 舊鍵和主檔不同，就可能有主檔沒有的進度：先一起保全（主檔不能用時，關掉鏡像也一樣）。
            // 這時讀不到舊鍵也沒關係：新主檔換了識別碼，之後的寫入不會蓋掉它
            const lr = wrote.formal && (mirror || cur.status !== 'ok') ? readLegacy() : {};
            if (lr.kind === 'found') keep(lr.raw, lr.raw !== raw);
          } else if (wrote.formal && legacy) {
            // 主檔是空的：先保全舊鍵原文（鏡像開著時它即將被蓋掉）。讀不到舊鍵就不替換，關掉鏡像時也一樣
            const lr = readLegacy();
            if (lr.kind === 'error') { const { doc: _d, ...res } = LEGACY_UNREADABLE(); return { result: res }; }
            if (lr.kind === 'found') keep(lr.raw, true);
          }
          puts.push([SLOT, text]);
          return { puts, result: { ok: true, status: 'ok', quarantined: puts.length > 1 } };
        });
      } catch (e) {
        if (wrote.formal) degrade(e);
        return { ...UNAVAILABLE(), backend };
      }
      if (!r.ok) return r;
      note(text);
      Object.assign(r, modeOf(wrote));
      await mirrorOut(text, doc.save_meta, safe); // 降級、暫存模式時不會鏡像
      announce({ rev: doc.save_meta?.rev ?? 0, by: me, replaced: true });
      return r;
    }),
    // 暫存模式：舊鍵讀不到時，玩家明確同意後，改用記憶體裡的暫存存檔繼續玩。
    // 不寫正式主檔、不讀寫舊鍵、不廣播、不呼叫 onStorageIssue；關閉或重新整理分頁後就沒了，保存靠 exportFile。
    // 前置條件不符回 { ok:false, status:'rejected', reason }：session（唯讀）、degraded（已降級，走既有降級流程）、
    // not-needed（這個 session 沒遇過舊鍵讀不到）、main-exists（正式主檔已有內容）。重複呼叫不重置暫存內容。
    async startTemp() {
      const no = (reason) => ({ ok: false, status: 'rejected', reason });
      if (readOnly) return no('session');
      if (!tempMode) {
        await S();
        if (degraded) return no('degraded');
        if (!legacyBlocked) return no('not-needed');
        const raw = await readMain(); // 只讀正式主檔，不碰舊鍵
        if (degraded) return no('degraded');
        if (raw != null) return no('main-exists');
        tempMode = true; degraded = true; issue = 'legacy-unreadable';
        store = memoryAdapter(); backend = 'temp';
      }
      const cur = await store.read(SLOT);
      return { ok: true, status: cur == null ? 'empty' : 'ok', temp: true, backend, persistent: false, notice: TEMP_NOTICE };
    },
    // 目前的主檔原文（降級時是記憶體裡的內容）；沒有內容回 null
    exportJSON: () => readMain(),
    // 備份提醒用：上次匯出時的 rev、時間，以及現在的內容是不是匯出的那一份；要不要提醒、何時提醒由各層決定（RFC §2.7）
    backupStatus: async () => {
      const raw = await readMain();
      const last = await readMain(EXPORT_KEY);
      const r = inspect(raw);
      const rev = r.doc?.save_meta?.rev ?? 0;
      let exp = null;
      try { exp = last ? JSON.parse(last) : null; } catch { exp = null; }
      // 只有確定「能匯回」的那份匯出才算備份；不能匯回或舊紀錄沒寫的（未知），都不消掉提醒
      const same = raw != null && isObj(exp) && exp.restorable === true && (exp.digest ? exp.digest === digest(raw) : false);
      const known = isObj(exp) && typeof exp.restorable === 'boolean';
      return { rev, exported_rev: exp?.rev ?? null, exported_at: exp?.at ?? null, exported_restorable: known ? exp.restorable : null, exported_reason: known && !exp.restorable ? (exp.reason ?? null) : null, changed_since_export: r.status === 'ok' && !same, persistent: !degraded };
    },
    // 下載 .sao.json 備份；匯入走 importFile
    exportFile: async ({ filename, document = globalThis.document, URL: U = globalThis.URL, Blob: B = globalThis.Blob } = {}) => {
      const raw = await readMain();
      if (raw == null) return { ok: false, status: degraded && !tempMode ? 'unavailable' : 'empty', reason: 'empty' };
      const name = filename || `aincrad-save-${new Date().toISOString().slice(0, 10)}${tempMode ? '-temp' : ''}.sao.json`;
      const blob = new B([raw], { type: 'application/json' });
      // 實際檔案大小（位元組），中文一個字是 3 個位元組
      const bytes = Number.isSafeInteger(blob?.size) ? blob.size : utf8Bytes(raw);
      // 先下載再判斷：下載要在玩家點擊的當下觸發，解碼要等一下
      const url = U.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => U.revokeObjectURL(url), REVOKE_DELAY_MS)?.unref?.(); // unref：Node 測試不必等它
      // 能不能匯回：用本版 importFile 的規則判斷（大小、格式、版本），不保證別的裝置有足夠空間
      // 和 importFile 一樣用 Blob 解碼後的文字判斷（解碼會去掉開頭的 BOM）
      let decoded = raw.replace(/^\uFEFF/, '');
      if (typeof blob?.text === 'function') { try { decoded = await blob.text(); } catch { /* 退回去掉 BOM 的原文 */ } }
      const check = inspect(decoded);
      const whyNot = bytes > MAX_IMPORT_BYTES ? 'too large'
        : check.status === 'ok' ? null
          : check.status === 'readonly' ? 'newer-major' : `unusable:${check.reason}`;
      const restorable = whyNot == null;
      const rev = check.doc?.save_meta?.rev ?? 0;
      // 只記在旁邊的鍵，不改存檔本身
      if (!readOnly) try { await store.update(() => ({ puts: [[EXPORT_KEY, JSON.stringify({ rev, at: new Date().toISOString(), digest: digest(raw), restorable, ...(whyNot ? { reason: whyNot } : {}) })]] }), EXPORT_KEY); } catch { /* 記不到也不影響下載 */ }
      // 不能匯回（太大、壞掉、版本較新）時照樣讓玩家把原文存下來救援，但明白回報原因
      return { ok: true, filename: name, bytes, restorable, ...(restorable ? {} : { reason: whyNot, limit: MAX_IMPORT_BYTES }), persistent: !degraded };
    },
    // 匯入 .sao.json（<input type=file> 的 File 或 Blob）。先讓玩家確認，舊存檔會留在隔離區
    importFile: moded(async (file, { confirmed } = {}) => {
      const no = (reason) => ({ ok: false, status: 'rejected', reason });
      if (confirmed !== true) return no('needs player confirmation');
      if (!file || typeof file.text !== 'function') return no('not a file');
      if (file.size > MAX_IMPORT_BYTES) return no('too large');
      let text;
      try { text = await file.text(); } catch (e) { return no(errText(e)); }
      return replaceNow(text, { confirmed: true }); // 已經輪到自己，不再排隊
    }),
    // 自己傳 channel 進來時，卸載前請先呼叫這裡回傳的取消函式
    onChange(cb) {
      if (!bc) return () => {};
      const c = bc; const h = (e) => { if (!tempMode) cb(e.data); }; // 暫存分頁不收正式分頁的通知
      c.addEventListener('message', h);
      return () => c.removeEventListener('message', h);
    },
    // 樓層卸載時呼叫：關掉本模組自己開的 BroadcastChannel（樓層自己傳進來的 channel 不動）
    close() { if (ownChannel) try { bc?.close(); } catch { /* 已關閉 */ } bc = null; },
  };
  // 同一個 session 的讀寫排隊，前一件真正結束才做下一件。否則後一件先出錯而降級時，
  // 前一件可能還在正式交易裡：它的結果進不了降級後的內容，也會跳過舊鍵的檢查。
  // 這些方法不能互相呼叫排隊後的版本，會等自己；isUnlocked 只呼叫 load，跟著它排隊
  const { load: loadNow, replace: replaceNow } = api;
  let tail = Promise.resolve();
  for (const k of ['load', 'patch', 'replace', 'exportJSON', 'backupStatus', 'exportFile', 'importFile', 'startTemp']) {
    const run = api[k];
    api[k] = (...args) => { const p = tail.then(() => run(...args)); tail = p.catch(() => {}); return p; };
  }
  return api;
}
