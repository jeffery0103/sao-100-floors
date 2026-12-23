// 玩家自訂 HUD 版面的偏好（位置、大小、透明度），跨樓層共用，存在瀏覽器 localStorage。
// 跟樓層存檔分開：只存版面，不存進度。直向、橫向各存一份，因為兩種方向的預設位置完全不同。
// 這個檔案不碰 DOM，可以直接在 Node 測試（tests/layout-prefs.test.mjs）。

/** localStorage 的鍵名。 */
export const STORAGE_KEY = 'aincrad-hud.layout.v1';

/** 可以自訂的項目。party（隊友頭像）和 minimap（小地圖槽）整組一起移動。 */
export const CONTROLS = ['stick', 'attack', 'skill1', 'skill2', 'dodge', 'jump', 'wheel', 'menu', 'party', 'minimap'];

/** 顯示用名稱（中、英）。 */
export const CONTROL_NAMES = {
  stick:['搖桿', 'Stick'], attack:['攻擊', 'Attack'], skill1:['劍技', 'Skill'], skill2:['爆發', 'Burst'],
  dodge:['閃避', 'Dodge'], jump:['跳躍', 'Jump'], wheel:['輪盤', 'Wheel'], menu:['選單', 'Menu'],
  party:['隊友', 'Party'], minimap:['小地圖', 'Minimap'],
};

/** 大小與透明度的範圍。大小下限 0.6 是為了讓 48 px 以上的鍵縮小後仍好按。 */
export const LIMITS = { scale:[0.6, 1.6], opacity:[0.2, 1] };
const MAX_OFFSET = 4000;   // 位移上限（CSS px），只為擋掉壞資料；實際位置另外夾在畫面內

export const DEFAULT_OVERRIDE = Object.freeze({ dx:0, dy:0, scale:1, opacity:1 });
const REPOSITIONED = ['menu', 'minimap', 'party'];
export const hasNewAnchor = id => REPOSITIONED.includes(id);
const hasAutoPosition = id => hasNewAnchor(id) || id === 'jump';
export const ORIENTATIONS = ['portrait', 'landscape'];
export const orientationOf = (w, h) => (h > w ? 'portrait' : 'landscape');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export function emptyPrefs() { return { v:1, portrait:{}, landscape:{} }; }

/** 把任意資料整理成合法的偏好：未知的項目丟掉，數值夾在範圍內，跟預設相同的項目不存。 */
export function sanitize(raw) {
  const out = emptyPrefs();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return out;
  for (const o of ORIENTATIONS) {
    const src = raw[o];
    if (!src || typeof src !== 'object') continue;
    for (const id of CONTROLS) {
      const it = src[id];
      if (!it || typeof it !== 'object') continue;
      const clean = {
        dx:Math.round(clamp(num(it.dx, 0), -MAX_OFFSET, MAX_OFFSET)),
        dy:Math.round(clamp(num(it.dy, 0), -MAX_OFFSET, MAX_OFFSET)),
        scale:Math.round(clamp(num(it.scale, 1), ...LIMITS.scale) * 100) / 100,
        opacity:Math.round(clamp(num(it.opacity, 1), ...LIMITS.opacity) * 100) / 100,
      };
      if (hasNewAnchor(id) && it.anchor === 'safe-area') clean.anchor = it.anchor;
      if (hasAutoPosition(id) && it.anchor === 'auto' && !clean.dx && !clean.dy) clean.anchor = it.anchor;
      if (clean.anchor === 'safe-area' || !isDefault(clean)) out[o][id] = clean;
    }
  }
  return out;
}

export const isDefault = it => it.dx === 0 && it.dy === 0 && it.scale === 1 && it.opacity === 1;

/** 讀偏好；沒有 localStorage（私密模式被擋、Node）或資料壞掉時回傳預設，不丟例外。 */
export function loadPrefs(storage = globalThis.localStorage) {
  try { return sanitize(JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null')); }
  catch { return emptyPrefs(); }
}

/** 存偏好；全部是預設時刪掉鍵。回傳是否寫入成功（空間滿或被擋時回 false）。 */
export function savePrefs(prefs, storage = globalThis.localStorage) {
  try {
    const clean = sanitize(prefs);
    if (ORIENTATIONS.every(o => !Object.keys(clean[o]).length)) storage?.removeItem(STORAGE_KEY);
    else storage?.setItem(STORAGE_KEY, JSON.stringify(clean));
    return !!storage;
  } catch { return false; }
}

/** 取得某方向某項目的設定（沒設定就是預設值）。 */
export function getOverride(prefs, orient, id) {
  return { ...DEFAULT_OVERRIDE, ...(prefs?.[orient]?.[id] || {}) };
}

/** 未標明自動定位的既有 v1 紀錄都沿用原錨點，包括位移為零的紀錄。 */
export function hasPositionOverride(prefs, orient, id) {
  const entry = prefs?.[orient]?.[id];
  return !!entry && entry.anchor !== 'auto';
}

/** 改某方向某項目的設定，回傳新的偏好物件（不改原本的）。 */
export function setOverride(prefs, orient, id, patch) {
  if (!CONTROLS.includes(id) || !ORIENTATIONS.includes(orient)) return sanitize(prefs);
  const next = sanitize(prefs);
  next[orient] = { ...next[orient], [id]:{ ...getOverride(next, orient, id), ...patch } };
  return sanitize(next);
}

/** 首次只調大小或透明度時，保留該項目的自動定位。 */
export function setStyleOverride(prefs, orient, id, key, value) {
  const patch = { [key]:value };
  if (hasAutoPosition(id) && !prefs?.[orient]?.[id]) patch.anchor = 'auto';
  return setOverride(prefs, orient, id, patch);
}

/** 恢復預設：給 id 只重設那一項；不給就重設整個方向。 */
export function resetPrefs(prefs, orient, id) {
  const next = sanitize(prefs);
  if (!ORIENTATIONS.includes(orient)) return next;
  if (id) { const { [id]:_, ...rest } = next[orient]; next[orient] = rest; }
  else next[orient] = {};
  return next;
}

/**
 * 預設中心點加上玩家位移，再夾在可用範圍內（safe-area 內縮 half）。
 * @param {[number, number]} base  預設中心點
 * @param {{dx:number, dy:number}} o
 * @param {number} half  項目半徑（已含縮放）
 * @param {{left:number, top:number, right:number, bottom:number}} box  可用範圍（畫面座標）
 */
export function placeWithin(base, o, half, box) {
  const x = base[0] + (o?.dx || 0), y = base[1] + (o?.dy || 0);
  const fit = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
  return [fit(x, box.left + half, box.right - half), fit(y, box.top + half, box.bottom - half)];
}

const intersects = (a, b, gap) => a.left < b.right + gap && a.right + gap > b.left
  && a.top < b.bottom + gap && a.bottom + gap > b.top;

/** 跳躍與隊伍相遇時，回傳能避開隊伍的最小左移量。 */
export function partyJumpShift(jump, party, box, obstacles, maxShift = Infinity) {
  const clearance = 2;
  if (!intersects(jump, party, clearance)) return 0;
  const shift = party.left - 4 - jump.right;
  if (shift >= 0 || -shift > maxShift || jump.left + shift < box.left) return 0;
  const shifted = { ...jump, left:jump.left + shift, right:jump.right + shift };
  return obstacles.every(rect => !intersects(shifted, rect, clearance)) ? shift : 0;
}

/** 隊伍優先維持右側，必要時縮小間距或讓未自訂的跳躍鍵稍往左移。 */
export function partyColumn(count, size, box, obstacles, jump) {
  const top = box.top + 8, right = box.right - 12;
  const height = Math.max(0, box.bottom - top - 3);
  const diameter = Math.min(size, height / count, Math.max(0, right - box.left));
  const spaces = count - 1, half = diameter / 2;
  const gap = spaces ? clamp((height - diameter * count) / spaces, 0, 8) : 0;
  const clearance = 2;
  const left = right - diameter;
  const bottomAt = g => top + count * diameter + spaces * g;
  // 隊伍右下角標有 3 px，讓出角標的可見範圍。
  const gapAtRight = rects => {
    let limit = box.bottom - 3;
    for (const rect of rects) {
      if (rect.right + clearance <= left || rect.left >= right + 3 + clearance || rect.bottom + clearance <= top) continue;
      limit = Math.min(limit, rect.top - 3 - clearance);
    }
    const remaining = limit - bottomAt(0);
    return remaining < 0 ? null : spaces ? Math.min(gap, remaining / spaces) : 0;
  };
  const all = jump ? [...obstacles, jump] : obstacles;
  const rightGap = gapAtRight(all);
  if (rightGap !== null) return { size:diameter, gap:rightGap, x:right - half, y:top + half };
  if (jump) {
    const gapWithoutJump = gapAtRight(obstacles);
    if (gapWithoutJump !== null) {
      const party = { left, right:right + 3, top, bottom:bottomAt(gapWithoutJump) + 3 };
      const jumpShift = partyJumpShift(jump, party, box, obstacles, (jump.right - jump.left) * .8);
      if (jumpShift) return { size:diameter, gap:gapWithoutJump, x:right - half, y:top + half, jumpShift };
    }
  }
  const bottom = bottomAt(gap);
  let x = right - half;
  for (const rect of [...all].sort((a, b) => b.left - a.left)) {
    if (rect.top >= bottom + 6 || rect.bottom <= top - 6) continue;
    if (x + half > rect.left - 6 && x - half < rect.right + 6) x = rect.left - 6 - half;
  }
  return { size:diameter, gap, x:Math.max(box.left + half, x), y:top + half };
}

/** 把互動提示放在最接近角色的空位，優先保留角色右側或正下方的對齊。 */
export function placePrompt(x, y, width, height, box, obstacles) {
  const maxX = Math.max(box.left, box.right - width), maxY = Math.max(box.top, box.bottom - height);
  x = clamp(x, box.left, maxX);
  y = clamp(y, box.top, maxY);
  const gap = 6;
  const isFree = (left, top) => {
    const panel = { left, top, right:left + width, bottom:top + height };
    return obstacles.every(rect => !intersects(panel, rect, gap));
  };
  if (isFree(x, y)) return [x, y];
  const xs = [box.left, maxX], ys = [box.top, maxY];
  for (const rect of obstacles) {
    xs.push(rect.left - gap - width, rect.right + gap);
    ys.push(rect.top - gap - height, rect.bottom + gap);
  }
  let best, score = Infinity;
  const consider = (left, top) => {
    if (left < box.left || left > maxX || top < box.top || top > maxY) return;
    const cost = 1.5 * (left - x) ** 2 + (top - y) ** 2;
    if (cost >= score || !isFree(left, top)) return;
    best = [left, top]; score = cost;
  };
  for (const top of ys) consider(x, top);
  for (const left of xs) consider(left, y);
  if (!best) for (const left of xs) for (const top of ys) consider(left, top);
  return best || [x, y];
}
