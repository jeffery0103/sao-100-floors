// 角色頁的內容：把共用存檔裡的角色資料整理好，產生 HTML。只顯示，不能操作。
// 純函式：不碰畫面、不讀寫任何儲存空間，資料由呼叫端傳進來。

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// 存檔裡的數字：要是範圍內的整數，否則當作沒有（null）。不可信的資料不丟錯
const int = (v, min, max = Number.MAX_SAFE_INTEGER) => (
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : null);
const text = (v) => (typeof v === 'string' && v !== '' ? v : null);

const CURSOR_ZH = { Green: '綠', Orange: '橘', Red: '紅' };

// 目前在哪一層、哪個場景。名稱從登錄表拿，拿不到就用編號和場景的 ID
function whereOf(current, floors) {
  if (!isObj(current)) return null;
  const floor = int(current.floor, 1, 100);
  if (floor === null) return null;
  const entry = isObj(floors) && Object.hasOwn(floors, floor) && isObj(floors[floor]) ? floors[floor] : null;
  const scene = text(current.scene);
  const scenes = isObj(entry?.scenes) ? entry.scenes : null;
  const sceneEntry = scene !== null && scenes && Object.hasOwn(scenes, scene) && isObj(scenes[scene]) ? scenes[scene] : null;
  return {
    floor,
    scene,
    floorName: text(entry?.title) ?? `第 ${floor} 層`,
    sceneName: scene === null ? null : (text(sceneEntry?.title) ?? scene),
  };
}

// status：'ok' 有存檔 | 'empty' 還沒有存檔 | 'unusable' 存檔讀不了
// 讀不了的時候不採用存檔裡的內容，名稱用登入時記下的玩家名稱。
// 回傳的都是新的物件，不把 doc 裡的物件直接交出去。
export function loadCharacter({ doc, status, playerId, current, floors } = {}) {
  const state = status === 'ok' && isObj(doc) ? 'ok' : status === 'empty' ? 'empty' : 'unusable';
  const where = whereOf(current, floors);
  if (state !== 'ok') {
    return {
      status: state, name: text(playerId) ?? '', where,
      level: null, exp: null, hp: null, hpMax: null, col: null, cursor: null, guild: null, placeholder: false,
    };
  }
  const player = isObj(doc.player) ? doc.player : {};
  const cursorId = typeof player.cursor_color === 'string' && Object.hasOwn(CURSOR_ZH, player.cursor_color) ? player.cursor_color : null;
  return {
    status: 'ok',
    name: text(player.handle) ?? text(playerId) ?? '',
    where,
    level: int(player.level, 1, 150),
    exp: int(player.exp, 0),
    hp: int(player.hp, 0),
    hpMax: int(player.hp_max, 1),
    col: int(player.col, 0),
    cursor: cursorId === null ? null : { id: cursorId, zh: CURSOR_ZH[cursorId] },
    guild: text(player.guild_id),
    // 共用存檔剛建立時等級和生命是預設值；明確是 true 才算
    placeholder: isObj(doc.save_meta) && doc.save_meta.placeholder_player === true,
  };
}

const DASH = '—';
const NO_GUILD = '沒有加入公會';
const PLACEHOLDER_NOTE = '等級和生命是預設值，還沒有樓層寫入真正的數值。';

// 千分位自己寫：不用會看電腦語系的格式化方法，每台電腦的結果一樣
const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const plain = (v) => (typeof v === 'number' && Number.isSafeInteger(v) ? String(v) : DASH);
const grouped = (v) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? group(v) : DASH);

const row = (label, value) => `<p class="shell-row shell-info"><span>${label}　${value}</span></p>`;
const note = (t) => `<p class="shell-note">${t}</p>`;

// 樓層名稱沒有以「第 N 層」開頭就補上，已經有就不重複（和地圖頁一致）
function whereText(w) {
  const name = w.floorName == null ? '' : String(w.floorName);
  const prefix = `第 ${w.floor} 層`;
  const floorLabel = name.startsWith(prefix) ? esc(name) : name === '' ? esc(prefix) : `${esc(prefix)} ${esc(name)}`;
  return `${floorLabel}${w.sceneName == null ? '' : `／${esc(w.sceneName)}`}`;
}

export function characterHtml(data) {
  const d = isObj(data) ? data : {};
  const where = isObj(d.where) ? whereText(d.where) : DASH;
  const head = [
    row('名稱', typeof d.name === 'string' && d.name !== '' ? esc(d.name) : DASH),
    row('所在位置', where),
  ];

  if (d.status === 'empty') return [...head, note('還沒有存檔')].join('');
  if (d.status !== 'ok') return [...head, note('存檔現在讀不了')].join('');

  const hp = d.hp == null && d.hpMax == null ? DASH : `${plain(d.hp)} / ${plain(d.hpMax)}`;
  const cursor = isObj(d.cursor) ? `${esc(d.cursor.zh)}（${esc(d.cursor.id)}）` : DASH;
  return [
    d.placeholder === true ? note(PLACEHOLDER_NOTE) : '',
    ...head,
    row('等級', plain(d.level)),
    row('經驗值', plain(d.exp)),
    row('生命', hp),
    row('珂爾', grouped(d.col)),
    row('游標顏色', cursor),
    row('公會', typeof d.guild === 'string' && d.guild !== '' ? esc(d.guild) : NO_GUILD),
  ].join('');
}
