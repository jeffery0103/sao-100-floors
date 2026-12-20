// 主程式偏好。只存主程式自己的設定（Esc 規則等），不碰各模組既有的鍵。
// 儲存區不能用時留在記憶體，照常運作。

export const PREFS_KEY = 'aincrad-shell.prefs.v1';
const DEFAULTS = Object.freeze({ escMode: 'rfc0004' });

export function createSettings({ storage = globalThis.localStorage } = {}) {
  let prefs = { ...DEFAULTS };
  let persistent = false;
  try {
    const raw = storage?.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (parsed.escMode === 'rfc0004' || parsed.escMode === 'menu-once') prefs.escMode = parsed.escMode;
      }
    }
    persistent = !!storage;
  } catch { persistent = false; }

  const subs = new Set();
  return {
    get persistent() { return persistent; },
    get(key) { return prefs[key]; },
    set(key, value) {
      if (!(key in DEFAULTS)) return false;
      prefs = { ...prefs, [key]: value };
      if (persistent) { try { storage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { persistent = false; } }
      for (const fn of subs) fn(key, value);
      return true;
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
