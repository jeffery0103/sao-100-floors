// 主程式偏好。只存主程式自己的設定（Esc 規則、畫面、聲音），不碰各模組既有的鍵。
// 儲存區不能用時留在記憶體，照常運作。

export const PREFS_KEY = 'aincrad-shell.prefs.v1';
export const DEFAULTS = Object.freeze({
  escMode: 'rfc0004',
  quality: 'auto',
  observeMode: false,
  skipIntro: false,
  reduceMotion: false,
  minimap: true,
  audioMuted: false,
  audioEffects: 1,
  audioAmbient: 1,
});
// 一次 set 引起的連鎖最多通知這麼多筆；訂閱者互相改值時才會碰到，沒有上限會永遠停不下來
const CHAIN_LIMIT = 100;

// 每個鍵的檢查：回傳可以存的值，不合格回傳 undefined。寫入和讀取共用同一套。
const oneOf = (...allowed) => (v) => (allowed.includes(v) ? v : undefined);
const flag = (v) => (typeof v === 'boolean' ? v : undefined);
const volume = (v) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : undefined);
const CHECKS = Object.freeze({
  escMode: oneOf('rfc0004', 'menu-once'),
  quality: oneOf('auto', 'detail', 'smooth'),
  observeMode: flag,
  skipIntro: flag,
  reduceMotion: flag,
  minimap: flag,
  audioMuted: flag,
  audioEffects: volume,
  audioAmbient: volume,
});

export function createSettings({ storage } = {}) {
  // 沒有原型的物件：get('constructor') 這類名稱讀不到原型上的東西
  let prefs = Object.assign(Object.create(null), DEFAULTS);
  let persistent = false;
  let raw = null;
  try {
    // 瀏覽器擋住儲存時，光是讀 localStorage 這個屬性就會丟錯，所以放在 try 裡
    if (storage === undefined) storage = globalThis.localStorage;
    raw = storage?.getItem(PREFS_KEY);
    persistent = !!storage;
  } catch { persistent = false; }
  // 解析和讀取分開：資料壞掉不代表儲存區不能用，下次寫入會整份蓋掉它
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      // 舊資料只有一個總音量：新的兩個音量哪個沒有合格的值，就沿用它。下次寫入時舊鍵自然消失
      const legacy = volume(parsed.audioVolume);
      if (legacy !== undefined) prefs.audioEffects = prefs.audioAmbient = legacy;
      for (const [key, check] of Object.entries(CHECKS)) {
        const value = check(parsed[key]);
        if (value !== undefined) prefs[key] = value;
      }
    }
  } catch (err) { console.warn('[shell] 偏好資料讀不懂，改用預設值', err); }

  const subs = new Set();
  const changes = []; // 還沒通知完的改變
  let notifying = false;
  // 訂閱者在通知途中又改值時先排隊，等目前這一筆通知完所有人，順序才不會顛倒
  const notify = (key, value) => {
    changes.push([key, value]);
    if (notifying) return;
    notifying = true;
    for (let sent = 0; changes.length; sent++) {
      if (sent === CHAIN_LIMIT) {
        // 值在 set 當下就改好了，這裡只丟掉還沒送出的通知
        console.error(`[shell] 設定通知連鎖超過 ${CHAIN_LIMIT} 筆，停止通知（最後一次改的是 ${changes.at(-1)[0]}）`);
        changes.length = 0;
        break;
      }
      const change = changes.shift();
      // 複製一份名單再通知：通知途中取消、重新訂閱或新增訂閱，都不會讓同一次變更多送或誤送
      for (const fn of [...subs]) {
        // 值已經改好了，訂閱者出錯不能讓寫入看起來失敗，也不能擋到其他訂閱者
        try { fn(...change); } catch (err) { console.warn('[shell] 設定訂閱者出錯', err); }
      }
    }
    notifying = false;
  };
  return {
    get persistent() { return persistent; },
    get(key) { return Object.hasOwn(CHECKS, key) ? prefs[key] : undefined; },
    set(key, value) {
      const next = Object.hasOwn(CHECKS, key) ? CHECKS[key](value) : undefined;
      if (next === undefined) return false;
      if (next === prefs[key]) return true;
      prefs = Object.assign(Object.create(null), prefs, { [key]: next });
      if (persistent) { try { storage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { persistent = false; } }
      notify(key, next);
      return true;
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
