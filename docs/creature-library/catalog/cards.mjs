// ai_assisted: true · human_reviewed: false
import { icon } from './icons.mjs'
import { reference, version } from '../kit/config.mjs'

export const escape = value =>
  String(value).replace(
    /[&<>"']/g,
    c =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  )

// Nine illustrations per contact sheet. Leave a narrow gutter around adjacent tiles.
function art(row) {
  if (row.model?.sources) return `<span class="photo model-art">F${escape(row.floors[0])} · 程式</span>`
  if (row.model) return `<span class="photo model-art">${row.model.preview
    ? `<img loading="lazy" src="../${escape(row.model.preview)}" alt="${escape(row.name)}模型預覽">`
    : 'F' + escape(row.floors[0]) + ' · GLB'}</span>`
  const n = Number(row.id) - 1,
    plate = 1 + Math.floor(n / 9)
  return `<span class="photo" role="img" aria-label="${escape(row.name)}概念圖"><span style="background-image:url('art/plate-${plate}.webp');background-position:${[1, 50, 99][n % 3]}% ${[1.5, 50, 98.5][Math.floor((n % 9) / 3)]}%"></span></span>`
}
function save(row, saved) {
  const selected = saved.has(row.id)
  return `<button class="bookmark" data-save="${row.id}" aria-pressed="${selected}" aria-label="收藏${escape(row.name)}">${icon('save', 19, selected)}</button>`
}
function actions(row) {
  if (row.ref !== reference) return ''
  return `<div class="actions">
    <a class="primary" href="preview.html">${icon('play')}預覽動作與習性</a>
    <a class="outline" href="import.html">${icon('download')}匯入樓層</a>
  </div>`
}
export function empty(working, guide) {
  const show = (view, label, list, description, action) => {
    const first = view === 'guide' ? list.find(x => x.id === '010') || list[0] : list[0]
    return `<button data-switch="${view}" class="portal ${view}">${first ? art(first) : ''}
      <span><strong>${label}</strong> <small>${list.length} ${view === 'guide' ? '種' : '筆'}</small></span>
      <span>${description}</span><b>${action} ${icon('right', 15)}</b>
    </button>`
  }
  return `<div class="panel empty">
    <i>${icon('leaf', 26)}</i><div><h3>目前沒有通過跨層正式驗收的版本</h3>
    <p>這個數字只計完整驗收。請到「開發中」逐件查看已有的模型與動作、授權條款及適用樓層。</p></div>
    <button data-about>收錄標準 ${icon('right', 15)}</button>
  </div>
  <div class="portals">
    ${show('working', '開發中', working, '查看模型與樓層程式。', '查看進度')}
    ${show('guide', '設計圖鑑', guide, '依棲地與習性挑選物種。', '瀏覽設計')}
  </div>
  <p class="note">圖鑑含開發中的物種，兩區數量不相加。插畫為概念圖。</p>`
}
function evidence(row) {
  const a = row.evidence
  if (!a) return '<p>' + escape(row.model?.license ?? '條款待查') + ' · 驗收資訊待查，請核對來源。</p>'
  const c = a.capabilities
  const cost = row.geometry
  const level = a.level ?? '待分級'
  return `<p>${escape(level)} · ${c.floor_verified ? '原層已驗收' : '原層待驗收'} · ${c.cross_floor_verified ? '跨層已驗收' : '跨層待驗收'}</p>
    ${cost ? `<p>主檔 ${cost.triangles.toLocaleString('en-US')} 面 · ${cost.band} 級${cost.mobile_candidate ? ' · 手機候選' : ''}</p>` : ''}
    <p>條款　${escape(a.license_note)}<br>跨層授權　${c.rights_verified ? '已核對' : '待核對'}</p>`
}

export function card(row, saved, featured = false) {
  if (row.model) return modelCard(row, saved)
  return `<article class="panel ${featured ? 'featured work' : 'card'}">
    <button data-open="${row.id}" class="cover" aria-label="查看${escape(row.name)}">${art(row)}</button>
    ${save(row, saved)}
    <div class="text">
      <div class="eyeline">${row.origin} 層 · ${escape(row.zone)}　/　圖鑑 ${row.id}</div>
      <button data-open="${row.id}" class="name">${escape(row.name)}${icon('right')}</button>
      <div class="tags"><span>${escape(row.role)}</span><span>${escape(row.size)}</span><span>${escape(row.rig)}</span></div>
      <p>${escape(row.behavior)}</p>
      ${featured ? actions(row) : row.ref === reference ? '<a class="jump" href="preview.html">預覽動作 →</a>' : ''}
      ${featured ? progress(row) : ''}
      ${featured ? `<button class="jump" data-open="${row.id}">檢視缺件與接續製作 ${icon('right', 15)}</button>` : ''}
    </div>
  </article>`
}
function progress(row) {
  if (row.ref !== reference) return ''
  return `<dl class="status">
    <dt>可試接</dt><dd>模型、29 根骨骼、七段動作、距離反應與重生</dd>
    <dt>待補</dt><dd>正式模型 ID、血量、掉落物 ID 與數量、授權與匯入審核</dd>
  </dl><p class="note">試接版 ${version}　·　032 與 034 試放，正式採用 0 層</p>`
}
export function modal(title, html) {
  return `<div class="bar"><h2 id="sheet-title">${escape(title)}</h2>
    <button data-close aria-label="關閉">${icon('x')}</button></div>${html}`
}
export function detail(row, saved, note) {
  const facts = {
    位置: row.location,
    原稿分類: row.role + ' · ' + row.rig,
    外觀: row.description,
    習性: row.behavior,
    ...row.facts,
  }
  const source = `https://github.com/waterdolphinkiller/sao-100-floors/blob/2f5d753fb21d8b6f200aacc350ac6d882580bcdf/floors/floor-032/monsters.md#L${row.line}`
  return modal(
    row.name,
    `<div class="portrait">${art(row)}${save(row, saved)}<small>概念圖</small></div>
    <div class="eyeline">第 ${row.origin} 層 · ${escape(row.zone)}　/　圖鑑 ${row.id}</div>
    ${row.status === 'working' ? progress(row) + actions(row) : '<p>已有設定與概念圖。待製作模型、骨架、動作及習性，尚未驗證相容性。</p>'}
    <h3>原稿設定</h3>
    <dl>${Object.entries(facts)
      .map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`)
      .join('')}</dl>
    <a href="${source}" rel="noopener" target="_blank">查看原文 · @CyberNovaPixelPulse ↗</a>
    <details id="join"><summary>${row.status === 'working' ? '接續製作' : '認領製作'}</summary>
      <p>記下想接手的部分。下載交接單給下一位創作者，對方可在同一物種載入。紀錄只存在這台裝置，不會送出或占用名額。</p>
      <label>分工、進度和下一步<textarea maxlength="800" rows="4" id="memo" placeholder="例如：動作已完成，下一步檢查落地位置。">${escape(note)}</textarea></label>
      <div class="actions"><button class="primary" id="keep">儲存並收藏</button>
      <button class="outline" id="handoff">下載交接單</button>
      <button class="outline" id="resume">載入交接單</button></div>
      <input type="file" id="file" accept=".json" hidden><output id="feedback" role="status"></output>
    </details>`
  )
}
export function about() {
  return modal(
    '資料來源與使用方式',
    `<h3>第一次試接</h3>
    <p>進入「開發中」選芽角兔，預覽七段動作。按「匯入樓層」選擇場景，下載 ZIP，開啟同一層的空場景並匯入。在「試驗場」看到的動作與樓層試放各自獨立，皆不計入正式採用。</p>
    <h3>收錄標準</h3><p>首頁只收錄模型、動作、習性、相容性、授權和遊戲匯入均已核定的版本。部分素材可試用時放在開發中。認領或收藏不會改動完成度。</p>
    <h3>全塔範圍</h3><p>可以查詢 001 至 100 層。開發中包含 GLB 和樓層程式。程式卡列出造型與更新邏輯，僅按原始碼分類，尚未逐一實機驗收。共用替身可能對應多個名稱。設計圖鑑收錄第 032 層 66 份設計，未收錄 067 守層者。篩選依原稿和索引適用樓層，試放地點不會增加結果。收益及互動屬於原稿設定。</p>
    <h3>作品來源</h3><p><a href="catalog/monsters.md">第 032 層圖鑑</a>由 @CyberNovaPixelPulse 撰寫。團隊自製芽角兔，概念圖由 AI 生成。AI 協作整理標籤與試接工具，待人工審閱。032 圖鑑內容 CC BY-SA 4.0，程式 MIT。其他模型依各檔來源核對授權。</p>
    <a href="README.md">查看試接說明與來源</a>`
  )
}

function modelCard(row, saved) {
  const m = row.model
  const source = 'https://github.com/waterdolphinkiller/sao-100-floors/blob/main/docs/'
  if (m.sources) {
    const links = m.sources.map(({ path, line }, i) =>
      `<a class="jump" href="${source + escape(path)}#L${line}">${i ? '更新邏輯' : '造型來源'} ↗</a>`
    )
    return `<article class="panel card model procedural">
      ${save(row, saved)}
      <div class="text">
        <div class="eyeline">${icon('cube', 15)} ${escape(row.floors[0])} 層 · 樓層程式</div>
        <h3 class="name">${escape(row.name)}</h3>
        <div class="tags"><span>${escape(row.stage)}</span></div>
        <p>${escape(m.note)}</p>
        ${evidence(row)}
        <div class="actions">${links.join('')}</div>
      </div>
    </article>`
  }
  return `<article class="panel card model">
    ${art(row)}${save(row, saved)}
    <div class="text">
      <div class="eyeline">${escape(row.format)} · ${escape(m.ranges.join('、'))} 層</div>
      <h3 class="name">${escape(row.name)}</h3>
      <div class="tags"><span>${escape(row.stage)}</span>${m.joints ? '<span>' + m.joints + ' 關節</span>' : ''}
      ${m.clips.length ? '<span>' + m.clips.length + ' 段動作</span>' : ''}</div>
      ${m.note ? '<p>' + escape(m.note) + '</p>' : ''}
      ${evidence(row)}
      <details><summary>檔案與來源</summary>
        <p>${escape(m.id)}</p>
        <p>${escape(m.clips.join(' · ') || 'GLB 未內嵌動作')}</p>
        ${m.low ? '<p>遠距版 ' + (row.low ? row.low.triangles.toLocaleString('en-US') + ' 面、' : '') + m.low.joints + ' 關節、' + m.low.clips.length + ' 段內嵌動作</p>' : ''}
        <a class="jump" href="${source + escape(m.source)}">來源與說明 ↗</a>
        ${m.revision ? `<a class="jump" href="https://github.com/waterdolphinkiller/sao-100-floors/pull/${m.revision}">修訂紀錄 #${m.revision} ↗</a>` : ''}
        ${m.license.includes('待') ? '' : `<a class="jump" href="${source + escape(m.path)}">檢視原檔 ↗</a>`}
      </details>
    </div>
  </article>`
}
