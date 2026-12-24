// 存檔服務：樓層只拿唯讀快照，用具名請求提出變更（RFC-0011 §2.7）。
// 後面接共用存檔模組：每一層開一個 openSave，具名請求翻成 patch。
// 原型用自己的資料庫（TRIAL_DB_NAME），不碰玩家真正的存檔。

import { openSave, idbAdapter, memoryAdapter, itemsByTab, SLOT } from '../../aincrad-save/save.js';

export const TRIAL_DB_NAME = 'aincrad-shell-trial';
// 通知頻道也用自己的名稱。共用存檔預設的 aincrad-save 是正式存檔在用的，不能串在一起
export const TRIAL_CHANNEL_NAME = 'aincrad-shell-trial';

// 把任何值變成說明文字，不會丟錯。轉不成字串（沒有原型的物件、message 的 getter 丟錯）
// 或根本沒有說明（null、undefined、空字串）時，用固定的一句
export const NO_ERROR_TEXT = '沒有錯誤說明';
export function errorText(err) {
  try {
    if (err === null || err === undefined) return NO_ERROR_TEXT;
    const raw = typeof err === 'object' || typeof err === 'function' ? (err.message ?? err) : err;
    return String(raw) || NO_ERROR_TEXT;
  } catch {
    return NO_ERROR_TEXT;
  }
}

// ── 寫存檔失敗時給玩家看的原因 ──
// 共用存檔的失敗結果是英文的狀態和原因代碼；玩家看到的 reason 換成中文，原本的代碼留在 detail。
// 不認得的情況寫成「進度沒有存成（代碼）」。主程式自己檢查出來的錯本來就是中文，原樣使用
const hasChinese = (text) => /[\u4e00-\u9fff]/.test(text);
const notSaved = (code) => `進度沒有存成（${code}）`;
function playerReason(status, reason, detail) {
  const text = typeof reason === 'string' ? reason : '';
  switch (status) {
    case 'readonly':
      if (text === 'newer-major') return '存檔是比較新的版本，這個版本只能讀、不能寫，進度沒有存成。請重新整理頁面，取得新的版本。';
      if (text === 'session') return '這次是唯讀的，進度不會存。';
      if (text === 'storage') return '瀏覽器的儲存空間現在不能寫入，進度沒有存成。';
      break;
    case 'unusable':
      if (text === 'json') return '存檔的資料損壞，讀不出來，進度沒有存成。';
      if (text === 'schema_version') return '存檔的版本標記看不懂，進度沒有存成。';
      if (text === 'invalid') return '存檔的內容不符合格式，進度沒有存成。';
      break;
    case 'unavailable':
      if (text === 'legacy-unreadable') return '舊版存檔讀不出來，進度沒有存成。';
      if (/quota/i.test(text)) return '儲存空間不夠，進度沒有存成。清出一些空間後再試。';
      return '儲存空間現在無法使用，進度沒有存成。';
    case 'rejected':
      if (text.startsWith('save guard:')) return '這次要存的內容動到了不屬於這一層的資料，已經擋下，進度沒有存成。';
      if (text.startsWith('save invalid:')) return '這次要存的內容不符合存檔格式，已經擋下，進度沒有存成。';
      if (hasChinese(text)) return text; // 請求的檢查（旗標名稱、值）在寫入的回呼裡丟的錯，本來就是中文
      break;
    default:
  }
  return notSaved(detail);
}

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// 一般物件：原型是 null，或原型本身沒有原型（任何一個環境的 Object.prototype 都算）。
// Map、Set、Date、RegExp、類別的實例的原型都還有上一層，不算
const isPlainObject = (v) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === null || Object.getPrototypeOf(proto) === null;
};

// 請求內容在送出當下複製一份。只收一般物件、陣列、字串、有限的數字、布林和 null 組成的資料，
// 其他一律丟錯（函式、undefined、Map、Set、Date、類別的實例、NaN、循環）。
// 邊走邊複製，每個屬性（包括 getter）只讀一次；複製出來的是乾淨的資料，之後怎麼改原物件都不影響
const copyData = (v, path, parents) => {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new TypeError(`請求內容只收有限的數字：${path}`);
    return v;
  }
  const array = Array.isArray(v);
  if (!array && !isPlainObject(v)) throw new TypeError(`請求內容只收一般物件、陣列、字串、有限的數字、布林和 null：${path}`);
  if (parents.includes(v)) throw new TypeError(`請求內容不能有循環：${path}`);
  parents.push(v);
  try {
    if (array) return Array.from({ length: v.length }, (_, i) => copyData(v[i], `${path}[${i}]`, parents));
    const out = {};
    for (const key of Object.keys(v)) {
      Object.defineProperty(out, key, { value: copyData(v[key], `${path}.${key}`, parents), enumerable: true, writable: true, configurable: true });
    }
    return out;
  } finally {
    parents.pop();
  }
};
const copyPayload = (payload) => {
  if (!isPlainObject(payload)) throw new TypeError('請求內容要是一般物件');
  return copyData(payload, '內容', []);
};

const deepFreeze = (v) => {
  if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); }
  return v;
};

const flagKey = (floor, name) => `flag_f${String(floor).padStart(3, '0')}_${name}`;
const FLAG_PREFIX_RE = /^flag_f\d{3}_/;

// 旗標名稱可以寫短名稱，也可以帶本層的完整前綴（不再加一次）。別層的前綴不行
const shortFlagName = (floor, name) => {
  if (typeof name !== 'string') throw new Error('旗標名稱只收小寫英數和底線，最長 64 字');
  const own = flagKey(floor, '');
  let short = name;
  if (name.startsWith(own)) short = name.slice(own.length);
  else if (FLAG_PREFIX_RE.test(name)) throw new Error('只能改本層的旗標');
  if (FLAG_PREFIX_RE.test(short)) throw new Error('旗標名稱不能再帶旗標前綴');
  if (!/^[a-z0-9_]{1,64}$/.test(short)) throw new Error('旗標名稱只收小寫英數和底線，最長 64 字');
  return short;
};

// 具名請求：名稱 → (共用存檔的寫入器, 內容) → 在 patch 裡同步執行；不合格就丟錯
// 旗標名稱只收小寫英數和底線（共用存檔的規則），只能改本層的旗標（寫入器開的就是這一層）。
// 記警告的函式自己丟錯也不能影響存檔和佇列，所以一律用 warn
const HANDLERS = {
  'flag.set'(w, { name, value }, { floor }) {
    const short = shortFlagName(floor, name);
    const allowed = typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value);
    if (!allowed) throw new Error('旗標值只接受字串、布林或有限的數字');
    w.setFlag(flagKey(floor, short), value);
  },
};

// 共用存檔沒有場景和安全點的欄位，放在這一層自己的世界資料裡
const commitTravel = (w, { scene, safePoint }) => {
  w.enterFloor();
  w.setWorld({ ...w.world(), shell: { scene, safe_point: safePoint } });
};

// 給真人驗收物品頁用的測試物品
const grantTestItems = (w) => {
  w.addItem('item-shell-test-sword', 1, { category: 'equipment', name_zh: '測試用單手劍', durability: 100 });
  w.addItem('item-shell-test-potion', 3, { category: 'consumable', name_zh: '測試用回復藥水' });
  w.addItem('item-shell-test-ore', 5, { category: 'material', name_zh: '測試用礦石' });
  w.addItem('item-shell-test-misc', 1, { name_zh: '測試用雜物' });
  w.addKeyItem({ item_id: 'item-shell-test-key', name_zh: '測試用通行證' });
  w.addCrystals('healing', 2);
  w.addCrystals('teleport', 1);
  w.setPlayer({ col: w.get().player.col + 100 });
};

// 讀 indexedDB 這個屬性本身就可能丟錯（例如被擋下的環境）：讀不到就當成沒有
const readIndexedDB = () => { try { return globalThis.indexedDB; } catch { return undefined; } };

// 整個分頁共用一個儲存後端。共用存檔每一層各開一個實例，儲存出問題時每個實例會各自退到自己的記憶體，
// 各層就讀到不同的進度。所以在這裡包一層：平常把 read、update 轉給真的後端，並記下每個鍵最後一次成功讀到或寫入的內容；
// 真的後端任何一次操作失敗，整個分頁從這一刻起改用同一份記憶體（內容從記下的那一份接著用），之後不再切回去。
// 這一層對共用存檔來說永遠是成功的，它的實例不會各自降級。
function sharedBackend(real, onFallback) {
  const known = new Map(); // 鍵 → 最後一次成功讀到或寫入的內容；null 是確認過沒有內容
  let memory = null;
  const fallBack = (err) => {
    if (memory) return;
    memory = memoryAdapter(new Map([...known].filter(([, text]) => typeof text === 'string')));
    onFallback(err);
  };
  return {
    get memory() { return memory; },
    async read(key = SLOT) {
      if (memory) return memory.read(key);
      try {
        const text = await real.read(key);
        known.set(key, text ?? null);
        return text;
      } catch (err) {
        fallBack(err);
        return memory.read(key);
      }
    },
    async update(fn, key = SLOT) {
      if (memory) return memory.update(fn, key);
      let ran = null;   // 回呼在真的後端上跑過：它讀到的內容和算出的結果
      let threw = null; // 回呼自己丟的錯，不是儲存的問題
      const wrapped = (current) => {
        try { return (ran = { current, out: fn(current) }).out; } catch (err) { threw = { err }; throw err; }
      };
      try {
        const result = await real.update(wrapped, key);
        if (ran) {
          known.set(key, ran.current ?? null);
          for (const [k, text] of ran.out?.puts ?? []) known.set(k, text);
        }
        return result;
      } catch (err) {
        if (threw) throw threw.err;
        fallBack(err);
        if (!ran) return memory.update(fn, key); // 回呼還沒跑過，在記憶體上跑一次
        // 回呼已經算出結果（例如交易提交時才失敗）：把它讀到的內容和結果放進記憶體，不再跑一次
        if (typeof ran.current === 'string') memory.map.set(key, ran.current);
        for (const [k, text] of ran.out?.puts ?? []) memory.map.set(k, text);
        return ran.out?.result;
      }
    },
  };
}

// adapter：測試可以傳進來。沒給時瀏覽器用試驗用的 IndexedDB，沒有 indexedDB 就用記憶體（不會保存）。
// handle：回傳玩家名稱（可以是 null）的函式，第一次建檔時當角色名稱。
// open：預設是共用存檔的 openSave，測試可以換。
// channel：別的分頁寫入時的通知頻道。有給（包括 null，代表不要頻道）就照給的用，服務不會替它關；
// 沒給時，環境有 BroadcastChannel 就自己開一個（第一次用到時才開，整個服務只開一個），沒有就是 null。
export function createSaveService({ log, adapter, handle, open = openSave, indexedDB = readIndexedDB(), channel } = {}) {
  const volatile = !adapter && !indexedDB; // 記憶體後端：關掉分頁就沒了
  const subs = new Set();
  const warn = (...args) => { try { log?.warn?.(...args); } catch { /* 記錄壞了不能拖垮存檔和佇列 */ } };
  const floors = new Map(); // 樓層 → { save, off }：每一層開一個，開過的留著重複用
  let issue = false;
  let issueReason = null;
  // 通知時資料已經寫入，訂閱者出錯只記下來。非同步訂閱者不等它，免得卡住後面的請求
  const notify = (change) => {
    const onError = (err) => warn(`[shell] 存檔請求 ${change.name} 的訂閱者出錯`, err);
    // 先複製一份名單：訂閱者在通知裡取消、重新訂閱，不會讓同一次變更收到好幾次
    for (const fn of [...subs]) {
      try { fn({ ...change })?.catch?.(onError); } catch (err) { onError(err); }
    }
  };
  // 儲存出問題：整個分頁改用同一份記憶體。只會發生一次
  const switched = (err) => {
    issue = true;
    issueReason = errorText(err);
    warn('[shell] 存檔的儲存出問題，整個分頁改存在同一份記憶體', err);
    notify({ name: 'storage', floor: null, persistent: false });
  };
  const backend = adapter ?? (indexedDB ? idbAdapter({ indexedDB, name: TRIAL_DB_NAME }) : null);
  const shared = backend ? sharedBackend(backend, switched) : null;
  const store = shared ?? memoryAdapter();
  let queue = Promise.resolve();
  let ownChannel = null; // 自己開的頻道，關服務時才要關
  let channelOpened = channel !== undefined;
  let theChannel = channel ?? null;
  let gatedChannel; // 包過一層的頻道，整個服務共用一個；undefined 是還沒包
  // 往外送的訊息只有「有保存」時才真的送：改存記憶體之後，這個分頁的寫入別的分頁讀不到，通知了只會讓它們白讀。
  // 收訊息、取消訂閱、關閉和其他屬性都轉給真正的頻道：讀、寫（onmessage 這類）都以真正的頻道為 this，共用存檔分不出差別。
  // postMessage 只有這一個出口：外面指定 postMessage 不會生效，也不丟錯
  const gate = (raw) => {
    if (raw == null) return null;
    const send = (...args) => (persistent() ? raw.postMessage(...args) : undefined);
    const bound = new Map(); // 方法綁好之後留著，同一個方法讀兩次拿到同一個函式
    return new Proxy(raw, {
      get(target, key) {
        if (key === 'postMessage') return send;
        const value = Reflect.get(target, key, target);
        // 處理函式（onmessage 這類）原樣給：讀回來要是當初指定的那一個
        if (typeof value !== 'function' || (typeof key === 'string' && key.startsWith('on'))) return value;
        const cached = bound.get(key);
        if (cached?.from === value) return cached.fn;
        const fn = value.bind(target);
        bound.set(key, { from: value, fn });
        return fn;
      },
      set(target, key, value) {
        if (key === 'postMessage') return true;
        return Reflect.set(target, key, value, target);
      },
    });
  };
  // 每一層的 openSave 都傳同一個頻道；一定要傳這個鍵，漏掉的話共用存檔會自己開名叫 aincrad-save 的頻道
  const channelFor = () => {
    if (!channelOpened) {
      channelOpened = true;
      try { theChannel = ownChannel = typeof globalThis.BroadcastChannel === 'function' ? new globalThis.BroadcastChannel(TRIAL_CHANNEL_NAME) : null; } catch { theChannel = ownChannel = null; }
    }
    if (gatedChannel === undefined) gatedChannel = gate(theChannel);
    return gatedChannel;
  };

  const persistent = () => !volatile && !issue;
  // 儲存出問題之後，記憶體裡還沒有任何存檔內容（讀不到、也還沒寫過）：不知道正式存檔裡有什麼，各層都照「儲存無法使用」報
  const untrusted = () => issue && !shared?.memory?.map.has(SLOT);
  const loadFor = async (floor) => {
    const state = await saveFor(floor).load();
    return untrusted() && state.status === 'empty' ? { ...state, status: 'unavailable', reason: 'storage' } : state;
  };

  const saveFor = (floor) => {
    let entry = floors.get(floor);
    if (entry) return entry.save;
    const save = open({
      floor,
      adapter: store,
      handle: handle?.() ?? undefined,
      legacy: null, // 不讀也不寫舊的存檔鍵
      mirror: false,
      dev: false, // 共用存檔預設看網址的 dev=1 變唯讀；主程式的 dev=1 是另一個意思，一定要明講
      channel: channelFor(),
      fallback: 'memory',
      // 儲存問題由上面的共用後端處理，各層的實例不會自己降級；萬一還是降級了（共用存檔自己的原因），也記下來
      onStorageIssue: (info) => {
        if (!issue) switched(info?.reason);
      },
    });
    // 別的分頁寫入時，通知訂閱者。所有層的實例聽的是同一個頻道，每一次外部寫入每個實例都會收到，
    // 所以只讓第一個實例通知：同一次外部寫入只通知一次，也不帶樓層（那個樓層只是「哪個實例收到」，不是「哪一層寫的」）
    const off = floors.size === 0 ? save.onChange(() => notify({ name: 'external', floor: null })) : () => {};
    entry = { save, off };
    floors.set(floor, entry);
    return save;
  };

  // 共用存檔的 patch 沒寫成：reason 是玩家看得懂的中文，原本的狀態和原因代碼放在 detail（給記錄和除錯用）
  const refused = (r) => {
    const detail = r.reason ? `${r.status}: ${r.reason}` : String(r.status);
    return { ok: false, status: 'rejected', reason: playerReason(r.status, r.reason, detail), detail };
  };
  const rejected = (name, err) => {
    warn(`[shell] 存檔請求 ${name} 被拒`, err);
    const detail = errorText(err);
    return { ok: false, status: 'rejected', reason: hasChinese(detail) ? detail : notSaved(detail), detail };
  };

  // 排進佇列、執行 patch。失敗用結果物件告訴呼叫端，佇列本身不帶錯誤往下傳
  const enqueue = (job) => {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  };
  const patchOn = async (floor, fn) => {
    const r = await saveFor(floor).patch(fn);
    return r.ok ? { ok: true, status: 'ok', persistent: r.persistent !== false && persistent() } : refused(r);
  };

  return {
    get backend() { return volatile || issue ? 'memory' : adapter ? 'custom' : 'indexeddb'; },
    get persistent() { return persistent(); },
    // 儲存出問題的原因（文字）；沒出問題是 null。給選單提示「沒有存檔」用，出問題的那一刻也會通知訂閱者 { name: 'storage', floor: null, persistent: false }
    get storageIssue() { return issueReason; },
    // 每次掛載拿到一份限域的介面；離場後 revoke，晚到的請求改不到資料
    forMount({ floor, scene }) {
      let live = true;
      const api = {
        // 排在已經送出的請求後面，才讀得到剛寫的
        snapshot() {
          return enqueue(async () => {
            const state = await loadFor(floor);
            const usable = state.status === 'ok' || state.status === 'empty';
            const prefix = flagKey(floor, '');
            // 值先複製再凍結：不能連存檔模組手上的物件一起凍住
            const flags = usable
              ? Object.fromEntries(Object.entries(state.doc?.world_flags ?? {}).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), deepFreeze(clone(v))]))
              : {};
            return Object.freeze({ floor, scene, flags: Object.freeze(flags), persistent: persistent(), ...(usable ? {} : { status: state.status }) });
          });
        },
        request(name, payload = {}) {
          if (!live) return Promise.resolve({ ok: false, status: 'revoked' });
          if (typeof name !== 'string' || !Object.hasOwn(HANDLERS, name)) return Promise.resolve({ ok: false, status: 'unsupported' });
          let data;
          try { data = copyPayload(payload); } catch (err) { return Promise.resolve(rejected(name, err)); }
          const result = enqueue(async () => {
            if (!live) return { ok: false, status: 'revoked' };
            let r;
            try {
              r = await patchOn(floor, (w) => HANDLERS[name](w, data, { floor, scene }));
            } catch (err) {
              return rejected(name, err);
            }
            if (!r.ok) return r;
            notify({ name, floor });
            return r;
          });
          return result;
        },
      };
      return { api, revoke: () => { live = false; } };
    },
    // 只有主程式本身會呼叫（換層提交）。失敗用回傳值告訴呼叫端
    commitTravel(floor, scene, safePoint) {
      return enqueue(async () => {
        try {
          const r = await patchOn(floor, (w) => commitTravel(w, { scene, safePoint }));
          if (r.ok) return { ok: true };
          warn('[shell] 安全點保存失敗', r.detail);
          return { ok: false, reason: r.reason, detail: r.detail };
        } catch (err) {
          warn('[shell] 安全點保存失敗', err);
          const detail = errorText(err);
          return { ok: false, reason: hasChinese(detail) ? detail : notSaved(detail), detail };
        }
      });
    },
    // ── 以下只給主程式用，不放進樓層拿到的 api ──
    // 背包內容給系統選單的物品頁看。回傳的都是副本
    // 讀取都排在已經送出的寫入後面
    inventory(floor) {
      return enqueue(async () => {
        const { status, doc } = await loadFor(floor);
        return { status, col: doc?.player?.col ?? 0, equipped: clone(doc?.inventory?.equipped ?? {}), tabs: itemsByTab(doc) };
      });
    },
    // 角色頁用：只交出 player 和 save_meta 兩段的副本，不把整份存檔（物品、旗標）交出去。
    // 沒有存檔時 doc 是 null；讀取丟錯不往外丟，當作讀不了
    character(floor) {
      return enqueue(async () => {
        try {
          const { status, doc } = await loadFor(floor);
          return { status, doc: doc ? { player: clone(doc.player), save_meta: clone(doc.save_meta) } : null };
        } catch (err) {
          warn('[shell] 角色資料讀取失敗', err);
          return { status: 'unusable', doc: null };
        }
      });
    },
    // persistent：底層已經回報 false 就維持 false，否則以服務的為準（各層的實例不知道整個分頁已經改用記憶體）
    backupStatus(floor) { return enqueue(async () => {
      const r = await saveFor(floor).backupStatus();
      return { ...r, persistent: r?.persistent !== false && persistent(), trial: true };
    }); },
    // 匯出成功的結果同樣處理；失敗的結果原樣回傳，不加欄位
    exportBackup(floor) {
      return enqueue(async () => {
        const r = await saveFor(floor).exportFile();
        return r?.ok === true ? { ...r, persistent: r.persistent !== false && persistent() } : r;
      });
    },
    // 加一批測試用的物品，給真人驗收看物品頁；回傳和 request 一樣的結果形狀
    grantTestItems(floor) {
      return enqueue(async () => {
        try { return await patchOn(floor, grantTestItems); } catch (err) { return rejected('grantTestItems', err); }
      });
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    // 先取消每一層的訂閱、關掉每一層的存檔，最後關掉自己開的頻道（傳進來的不關）。可以重複呼叫
    close() {
      for (const { save, off } of floors.values()) { off(); save.close(); }
      floors.clear();
      if (ownChannel) {
        try { ownChannel.close(); } catch { /* 已經關了 */ }
        ownChannel = null;
        theChannel = null;
        channelOpened = false; // 關掉之後如果還有人用，下次再開一個新的
        gatedChannel = undefined;
      }
    },
  };
}
