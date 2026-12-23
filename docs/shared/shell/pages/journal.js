// 任務頁的內容：讀各層描述檔的 quests，用任務日誌唯讀地讀出進度，分成三組，產生 HTML。
// 不碰畫面（不用 document）。任務日誌用 readOnly 建立，這裡不寫入玩家的資料。
// 任務定義的細部格式在這裡用 defineQuests 檢查（描述檔只查外形）。

import { createQuestLog as defaultCreateQuestLog, defineQuests as defaultDefineQuests } from '../../quest-log/quest-log.js';

const GROUPS = [['active', '進行中'], ['ready', '可回報'], ['done', '已完成']];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// floors：{ 樓層: 描述檔 }。回傳 { status, groups, note, invalid }：
//   status：
//     'ok'        有資料（三組可能都是空的）
//     'no-data'   沒有任何樓層提供 quests
//     'unusable'  任務日誌的儲存讀不了，note 是它給的說明
//     'bad-data'  合起來的任務日誌建不起來（例如各層的任務 ID 互相重複），note 是說明
//   invalid：格式被拒的層，[{ floor, reason }]。那一層不列任務，其他層照常。
export function loadJournal({ floors = {}, storage, createQuestLog = defaultCreateQuestLog, defineQuests = defaultDefineQuests } = {}) {
  const groups = { active: [], ready: [], done: [] };
  const quests = [];
  const invalid = [];
  let withQuests = 0;
  for (const [floor, desc] of Object.entries(floors)) {
    if (!Array.isArray(desc?.quests)) continue;
    withQuests += 1;
    try {
      defineQuests(desc.quests);
      quests.push(...desc.quests);
    } catch (err) {
      invalid.push({ floor: Number(floor), reason: err?.message ?? String(err) });
    }
  }
  if (!withQuests) return { status: 'no-data', groups, note: '', invalid };
  if (!quests.length) return { status: 'ok', groups, note: '', invalid };

  let log;
  try {
    log = createQuestLog({ quests: defineQuests(quests), flags: () => undefined, storage, readOnly: true });
  } catch (err) {
    return { status: 'bad-data', groups, note: `任務資料有誤：${err?.message ?? err}`, invalid };
  }
  if (log.status === 'unusable') return { status: 'unusable', groups, note: log.warning, invalid };

  // entries() 只列出已接取的任務；還沒接取的不出現
  for (const e of log.entries()) {
    const next = e.next;
    groups[e.state]?.push({
      floor: e.floor,
      title: e.title,
      next: next?.text ?? '',
      // 只有步驟要去的樓層和任務所在樓層不同時才列出
      toFloor: next && next.floor !== e.floor ? next.floor : null,
    });
  }
  return { status: 'ok', groups, note: log.warning, invalid };
}

const rowHtml = (r) => `<li><b>${esc(r.title)}</b>（第 ${esc(r.floor)} 層）`
  + (r.next ? `<br>下一步：${esc(r.next)}` : '')
  + (r.toFloor ? `<br>要去第 ${esc(r.toFloor)} 層` : '')
  + '</li>';

export function journalHtml(data) {
  if (data.status === 'no-data') return '<p>目前接入的樓層都沒有提供任務資料。</p>';
  const parts = [];
  if (data.status === 'bad-data') parts.push(`<p>${esc(data.note)}</p>`);
  if (data.status === 'unusable') parts.push(`<p>任務紀錄無法讀取。${esc(data.note)}</p>`);
  const shown = GROUPS.filter(([key]) => data.groups[key].length);
  for (const [key, label] of shown) {
    parts.push(`<h3>${label}</h3><ul>${data.groups[key].map(rowHtml).join('')}</ul>`);
  }
  if (!shown.length && data.status === 'ok') parts.push('<p>目前沒有進行中的任務。</p>');
  if (data.status === 'ok' && data.note) parts.push(`<p>${esc(data.note)}</p>`);
  // 格式有誤的層放在最下面，其他層照常顯示
  for (const { floor } of data.invalid ?? []) parts.push(`<p>第 ${esc(floor)} 層的任務資料格式有誤</p>`);
  return parts.join('');
}
