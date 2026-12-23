// SAO 100 Floors — Floor 005 Cross-Page State (localStorage, same-origin)
// Persists inventory, collected wild strains, Boss HP/state/rewardGranted,
// and a one-shot landing/transition flag across index.html <-> labyrinth.html.

export const STORAGE_KEYS = {
  inventory: 'sao_f005_inventory',
  collectedStrains: 'sao_f005_collected_strains',
  boss: 'sao_f005_boss',
  spawnFlag: 'sao_f005_spawn_flag',
};

export const INHIBITOR_ITEM_NAME = '培養抑制劑';
export const WILD_STRAIN_ITEM_NAME = '野生菌株';
export const BUCKLER_ITEM_NAME = '活織圓盾';
export const TOTAL_WILD_STRAINS = 8; // 3 overworld + 5 labyrinth

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage access blocked (private mode / sandbox)
  }
  return null;
}

export function loadInventory() {
  const map = new Map();
  const st = getStorage();
  if (!st) return map;
  try {
    const raw = st.getItem(STORAGE_KEYS.inventory);
    if (!raw) return map;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) {
        const n = Math.floor(Number(v));
        if (typeof k === 'string' && k.length > 0 && Number.isFinite(n) && n > 0) {
          map.set(k, n);
        }
      }
    }
  } catch {
    // Ignore corrupt storage payload
  }
  return map;
}

export function saveInventory(invMap) {
  const st = getStorage();
  if (!st || !invMap) return;
  try {
    const obj = {};
    for (const [k, v] of invMap.entries()) {
      const n = Math.floor(Number(v));
      if (Number.isFinite(n) && n > 0) obj[k] = n;
    }
    st.setItem(STORAGE_KEYS.inventory, JSON.stringify(obj));
  } catch {
    // Ignore quota / security errors
  }
}

export function loadCollectedStrains() {
  const set = new Set();
  const st = getStorage();
  if (!st) return set;
  try {
    const raw = st.getItem(STORAGE_KEYS.collectedStrains);
    if (!raw) return set;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      for (const id of arr) {
        if (typeof id === 'string' && id.length > 0) set.add(id);
      }
    }
  } catch {
    // Ignore corrupt payload
  }
  return set;
}

export function saveCollectedStrains(strainSet) {
  const st = getStorage();
  if (!st || !strainSet) return;
  try {
    st.setItem(STORAGE_KEYS.collectedStrains, JSON.stringify(Array.from(strainSet)));
  } catch {
    // Ignore quota / security errors
  }
}

export function loadBossState(maxHp = 3) {
  const fallback = { hp: maxHp, state: 'inactive', rewardGranted: false };
  const st = getStorage();
  if (!st) return fallback;
  try {
    const raw = st.getItem(STORAGE_KEYS.boss);
    if (!raw) return fallback;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return fallback;
    const rawHp = Math.floor(Number(obj.hp));
    const hp = Number.isFinite(rawHp) ? Math.max(0, Math.min(maxHp, rawHp)) : maxHp;
    let state = typeof obj.state === 'string' ? obj.state : 'inactive';
    if (hp === 0 || state === 'done') {
      return {
        hp: 0,
        state: 'done',
        rewardGranted: Boolean(obj.rewardGranted),
      };
    }
    // Outside Boss Room on fresh page load, active encounters resume cleanly via paused -> active
    if (state === 'active') state = 'paused';
    if (state !== 'inactive' && state !== 'paused') state = 'inactive';
    return {
      hp,
      state,
      rewardGranted: false,
    };
  } catch {
    return fallback;
  }
}

export function saveBossState(boss) {
  const st = getStorage();
  if (!st || !boss) return;
  try {
    const payload = {
      hp: Math.max(0, Math.floor(Number(boss.hp) || 0)),
      state: boss.state === 'done' ? 'done' : (boss.state === 'active' || boss.state === 'paused' ? 'paused' : 'inactive'),
      rewardGranted: Boolean(boss.rewardGranted),
    };
    st.setItem(STORAGE_KEYS.boss, JSON.stringify(payload));
  } catch {
    // Ignore quota / security errors
  }
}

export function writeSpawnFlag(dest, from, transition = true) {
  const st = getStorage();
  if (!st) return;
  try {
    st.setItem(
      STORAGE_KEYS.spawnFlag,
      JSON.stringify({
        dest,
        from,
        transition: Boolean(transition),
        ts: Date.now(),
      })
    );
  } catch {
    // Ignore quota / security errors
  }
}

export function consumeSpawnFlag(maxAgeMs = 60000) {
  const st = getStorage();
  if (!st) return null;
  try {
    const raw = st.getItem(STORAGE_KEYS.spawnFlag);
    st.removeItem(STORAGE_KEYS.spawnFlag);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || typeof data.dest !== 'string') return null;
    const age = Date.now() - Number(data.ts || 0);
    if (age < -5000 || age > maxAgeMs) return null;
    return data;
  } catch {
    try { st.removeItem(STORAGE_KEYS.spawnFlag); } catch {}
    return null;
  }
}
