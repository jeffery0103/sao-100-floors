// 地圖頁的內容：全塔一覽（每層一筆），以及目前這一層的區域（讀探索紀錄）。
// 不碰畫面（不用 document）。探索紀錄用 readOnly 建立，這裡不寫入玩家的資料。

import { createExploration as defaultCreateExploration } from '../../exploration/exploration.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// floors：{ 樓層: 描述檔 }。unlocked 是解鎖的樓層陣列；沒給時解鎖欄位是 null（不知道）。
// status：'ok' 這一層有區域紀錄 | 'empty' 這一層沒有區域紀錄 | 'unusable' 探索紀錄讀不了（note 是說明）
export function loadMap({ floors = {}, current, unlocked, storage, createExploration = defaultCreateExploration } = {}) {
  const tower = Object.keys(floors).map(Number).sort((a, b) => a - b).map((floor) => ({
    floor,
    title: floors[floor]?.title ?? '',
    current: floor === current,
    unlocked: Array.isArray(unlocked) ? unlocked.includes(floor) : null,
  }));

  const exp = createExploration({ storage, readOnly: true });
  if (exp.status === 'unusable') return { status: 'unusable', tower, zones: [], note: exp.warning };
  if (!Number.isInteger(current) || current < 1 || current > 100) return { status: 'empty', tower, zones: [], note: '' };

  const known = exp.known(current);
  const names = floors[current]?.zones ?? {};
  // 區域名稱：描述檔的 zones 有寫就用，沒寫就用 ID
  const nameOf = (id) => (Object.hasOwn(names, id) ? names[id] : id);
  // 親自到訪優先於看過地圖：同一個區域只列一次，以到訪為準
  const visited = new Set(known.visited);
  const zones = [
    ...known.visited.map((id) => ({ id, name: nameOf(id), level: 'visited' })),
    ...known.charted.filter((id) => !visited.has(id)).map((id) => ({ id, name: nameOf(id), level: 'charted' })),
  ];
  return { status: zones.length ? 'ok' : 'empty', tower, zones, note: exp.warning };
}

const LEVEL_LABEL = { visited: '到過', charted: '只看過地圖' };

export function mapHtml(data) {
  const towerRows = data.tower.map((r) => {
    const marks = [r.current ? '目前所在' : '', r.unlocked === true ? '已解鎖' : '', r.unlocked === false ? '未解鎖' : '']
      .filter(Boolean).join('、');
    // 有些樓層的標題自己就寫了「第 N 層」，不要再加一次
    const label = String(r.title ?? '').startsWith(`第 ${r.floor} 層`) ? esc(r.title) : `第 ${esc(r.floor)} 層 ${esc(r.title)}`;
    return `<li>${label}${marks ? `（${marks}）` : ''}</li>`;
  });
  const parts = [`<h3>全塔</h3><ul>${towerRows.join('')}</ul>`];

  if (data.status === 'unusable') {
    parts.push(`<p>探索紀錄無法讀取。${esc(data.note)}</p>`);
  } else if (!data.zones.length) {
    parts.push('<p>這一層還沒有探索紀錄。</p>');
  } else {
    const zoneRows = data.zones.map((z) => `<li>${esc(z.name)}（${LEVEL_LABEL[z.level]}）</li>`);
    parts.push(`<h3>這一層的區域</h3><ul>${zoneRows.join('')}</ul>`);
  }
  return parts.join('');
}
