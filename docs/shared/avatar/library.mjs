// AI-assisted, human_reviewed: false
import { entries, search, tasks, packet, types, base } from './library-data.mjs'
import { resolveMotion } from './catalog.mjs'
const $ = (s) => document.querySelector(s)
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const repo = 'https://github.com/waterdolphinkiller/sao-100-floors/'
const blob = (p) => repo + 'blob/main/' + p
const file = (p) => globalThis.avatarOffline?.url(p) ?? '../../' + p.slice(5)
const link = (p, text) =>
  '<a href="' + blob(p) + '" target="_blank" rel="noopener">' + esc(text || p) + '</a>'
const icons = {
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  model: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  motion: 'M5 3l15 9-15 9Z',
  gear: 'M3 21l5-5M3 13l8 8M7 15 18 4l3-1-1 4L9 18M3 4l2 5 3 2M14 14l7 7m-7-2 5-5',
  look: 'M8 3a4 3 0 0 0 8 0l6 3-2 6-3-2v11H7V10l-3 2-2-6z',
  guide: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  saved: 'M6 3h12v18l-6-4-6 4z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  list: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  old: 'M3 12a9 9 0 1 0 2-6L3 9m0-5v5h5m4-2v6l4 2',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
}
const icon = (k, size = 18) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  (icons[k] || icons.guide) +
  '"/></svg>'
const dlg = $('#detail'),
  saved = new Set()
try {
  for (const k of JSON.parse(localStorage.getItem('avatar:p2:favs') || '[]')) saved.add(k)
} catch {}
const data =
  globalThis.avatarOffline?.data ??
  (await fetch('./catalog.json')
    .then((r) => r.json())
    .catch(() => null))
if (!data) {
  $('#cards').innerHTML = '清冊無法讀取。請從 HTTP 網站或離線版開啟。'
  throw Error('Missing catalog')
}
const rows = entries(data),
  index = new Map(rows.map((r) => [r.key, r]))
const recommended = [
  'npc_intel_ranger',
  'npc_assault_light_knight',
  'npc_female_blacksmith_classic',
  'npc_kob_shield_guard',
  'npc_potion_crystal_merchant',
  'npc_female_blacksmith_lisbeth',
  'npc_town_gate_guard',
  'hero_asuna',
]
const rank = (x) => (recommended.includes(x.key) ? recommended.indexOf(x.key) : 10)
rows.sort((a, b) => rank(a) - rank(b))
const common = rows.filter((r) => ['model', 'motion', 'gear', 'look'].includes(r.type))
const format = (n) => (n >= 1048576 ? (n / 1048576).toFixed(2) + ' MB' : Math.ceil(n / 1024) + ' KB')
const version = (a) => a.updated || ''
const openLink = (x) =>
  '<a class="btn" href="#item/' + encodeURIComponent(x.key) + '">' + esc(x.title) + '</a>'
const options = (pairs, val) =>
  pairs
    .map(
      ([v, t]) =>
        '<option value="' + esc(v) + '" ' + (v === val ? 'selected' : '') + '>' + esc(t) + '</option>',
    )
    .join('')
let tab = 'all',
  filter = '',
  page = 1,
  list = false,
  favOnly = false,
  current,
  cleanup,
  baseHash = '',
  token = 0,
  lastFocus
const stop = () => {
  token++
  cleanup?.()
  cleanup = null
}
const msg = (t) => {
  const n = $('#toast')
  ;(dlg.open ? dlg : document.body).append(n)
  n.textContent = t
  clearTimeout(msg.t)
  msg.t = setTimeout(() => (n.textContent = ''), 2600)
}
const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(text)
    msg('已複製')
  } catch {
    const ta = document.createElement('textarea')
    ;(dlg.open ? dlg : document.body).append(ta)
    ta.value = text
    ta.select()
    if (document.execCommand('copy')) msg('已複製')
    else prompt('請複製以下內容', text)
    ta.remove()
  }
}
$('#form').insertAdjacentHTML('afterbegin', icon('search', 22))
$('#saved').insertAdjacentHTML('afterbegin', icon('saved'))
$('#version').textContent = 'v' + data.avatar + ' · AI 協作 · 待人工審閱'
if (globalThis.avatarOffline) $('#lab').href = globalThis.avatarOffline.lab
function card(x) {
  const a = x.info,
    img = a.preview,
    book = saved.has(x.key)
  const note =
    x.type === 'motion'
      ? a.duration.toFixed(2) + ' 秒'
      : x.type === 'old'
        ? a.id
        : x.low
          ? '2 種精細度'
          : a.bytes
            ? format(a.bytes)
            : x.group
  const picture = img ? '<img loading="lazy" alt="" src="' + file(img) + '">' : icon(x.type, 46)
  return (
    '<article class="card"><a href="#item/' +
    encodeURIComponent(x.key) +
    '"><div class="picture ' +
    x.type +
    ' ' +
    (img && a.type === 'npcs' ? 'portrait' : a.type === 'players' ? 'smallhero' : '') +
    '">' +
    picture +
    '<span>' +
    esc(x.type === 'motion' ? x.group + '　' + (a.id || '') : x.group) +
    '</span></div><div class="meta"><h3>' +
    esc(x.title) +
    '</h3><p>' +
    esc(x.sub) +
    '</p><div class="row"><span class="tag ' +
    (x.status.includes('需') || x.status.includes('待') || x.type === 'old'
      ? 'warn'
      : x.type === 'motion'
        ? 'ok'
        : '') +
    '">' +
    x.status +
    '</span>' +
    esc(note) +
    '</div></div></a><button class="fav ' +
    (book ? 'active' : '') +
    '" aria-label="收藏 ' +
    esc(x.title) +
    '" aria-pressed="' +
    book +
    '" data-fav="' +
    esc(x.key) +
    '">' +
    icon('saved', 17) +
    '</button></article>'
  )
}
function render() {
  const q = $('#q').value.trim()
  const result = search(rows, q).filter((x) => !favOnly || saved.has(x.key))
  const tabs = ['all', 'model', 'motion', 'gear', 'look', 'guide', 'old', 'ref']
  const by = (t) => result.filter((x) => (t === 'all' ? q || favOnly || common.includes(x) : x.type === t))
  $('#tabs').innerHTML = tabs
    .map(
      (t) =>
        '<button class="' +
        (tab === t ? 'on' : '') +
        '" data-tab="' +
        t +
        '">' +
        icon(t) +
        (types[t] || '全部') +
        '<small>' +
        by(t).length +
        '</small></button>',
    )
    .join('')
  let items = by(tab)
  const filters = [
    ...new Set(items.flatMap((x) => [x.group, x.status, x.low ? '有遠距版' : '']).filter(Boolean)),
  ]
  if (!filters.includes(filter)) filter = ''
  $('#filter').innerHTML = options([['', '所有條件'], ...filters.map((f) => [f, f])], filter)
  if (filter)
    items = items.filter((x) => filter === x.group || filter === x.status || (filter === '有遠距版' && x.low))
  if ($('#sort').value === 'az') items.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'))
  if ($('#sort').value === 'new')
    items.sort((a, b) =>
      version(b.type === 'motion' ? data.library : b.info).localeCompare(
        version(a.type === 'motion' ? data.library : a.info),
      ),
    )
  const pages = Math.ceil(items.length / 12)
  page = Math.max(1, Math.min(page, pages))
  $('#saved').style.color = favOnly ? '#79e4ff' : ''
  $('#count').textContent = (favOnly ? '收藏 ' : q ? '符合 ' : '共 ') + items.length + ' 筆'
  $('#notice').textContent = /^[a-z]\d+$/i.test(q)
    ? '短碼僅供比對。請先確認來源版本，再選擇動作。'
    : tab === 'old'
      ? '舊版僅保留規格，不能自動播放或下載。'
      : tab === 'look'
        ? '第 056 層 HCS 討論樣本，非已完成的分件服裝。'
        : tab === 'all' && !q && !favOnly
          ? ''
          : tab === 'ref'
            ? '外部資源，只供查閱來源。'
            : ''
  $('#cards').className = list ? 'list' : ''
  $('#cards').innerHTML =
    items
      .slice((page - 1) * 12, page * 12)
      .map(card)
      .join('') ||
    '<div class="panel solo"><h3>' +
      (favOnly ? '收藏中沒有符合的項目' : '沒有符合的資源') +
      '</h3><p>試試「鐵匠」或「巡邏」，也可到製作中心查缺件處理方式。</p><button data-reset>清除條件</button> <a href="#make">製作中心</a></div>'
  $('#layout').innerHTML = icon(list ? 'all' : 'list')
  $('#layout').setAttribute('aria-label', list ? '切換格狀' : '切換清單')
  $('#paging').innerHTML =
    pages <= 1
      ? ''
      : Array.from(
          { length: pages },
          (_, i) =>
            '<button data-page="' +
            (i + 1) +
            '" class="' +
            (i + 1 === page ? 'active' : '') +
            '">' +
            (i + 1) +
            '</button>',
        ).join('')
}
function library() {
  return !$('#catalogue').hidden
}
function reset() {
  filter = ''
  page = 1
  tab = 'all'
  favOnly = false
  $('#sort').value = ''
  $('#q').value = ''
}
function jump() {
  if (scrollY > $('#catalogue').offsetTop) $('#catalogue').scrollIntoView()
}
function home() {
  if (location.hash !== '#home') location.hash = 'home'
  else route()
}
$('#form').onsubmit = (e) => {
  e.preventDefault()
  $('#catalogue').scrollIntoView()
}
$('#q').oninput = () => {
  page = 1
  tab = 'all'
  filter = ''
  render()
}
$('#filter').onchange = (e) => {
  filter = e.target.value
  page = 1
  render()
}
$('#sort').onchange = () => {
  page = 1
  render()
}
$('#layout').onclick = () => {
  list = !list
  render()
}
$('#topics').onclick = (e) => {
  if (e.target.matches('button')) {
    reset()
    $('#q').value = e.target.textContent
    render()
  }
}
$('#saved').onclick = () => {
  const was = favOnly
  reset()
  favOnly = !was
  if (!library()) {
    location.hash = 'saved'
  } else render()
}
$('#catalogue').onclick = (e) => {
  const el = e.target.closest('button')
  if (!el) return
  const d = el.dataset
  if (d.tab) {
    tab = d.tab
    filter = ''
    page = 1
  } else if (d.page) {
    page = Number(d.page)
    jump()
  } else if (d.fav) {
    saved.has(d.fav) ? saved.delete(d.fav) : saved.add(d.fav)
    try {
      localStorage.setItem('avatar:p2:favs', JSON.stringify([...saved]))
    } catch {
      msg('僅保留於本次瀏覽')
    }
  } else if (el.hasAttribute('data-reset')) reset()
  else return
  const scroll = $('#tabs').scrollLeft
  render()
  $('#tabs').scrollLeft = scroll
  if (d.tab) $('#tabs .on').focus({ preventScroll: true })
}
const aiTask = (i) => {
  const [title, goal, q] = tasks[i]
  const match = search(rows, q).filter((x) => x.type !== 'old' || q === 'M11')
  return [
    '任務　' + title,
    goal,
    '先核對資源及相容性。沒有合適素材請列出缺件，勿把候選當成已確認成果。',
    ...match.map((x) => packet(data, x)),
  ].join('\n\n')
}
function extra(key) {
  const info = $('#extra')
  if (key === 'ai') {
    info.innerHTML =
      '<h2>把任務交給 AI</h2><p>選擇需求，複製包含實際路徑、相容限制與驗法的文字。資料只在本機整理。</p><div class="panel"><div class="row"><select id="task" aria-label="製作任務">' +
      options(tasks.map((t, i) => [i, t[0]])) +
      '</select><button id="give" class="primary">複製給 AI</button><a class="btn" download="catalog.json" href="' +
      file(base + 'catalog.json') +
      '">下載 JSON 清冊</a></div><pre id="prompt"></pre></div><div class="panel"><h3>在專案根目錄查詢</h3><pre>node scripts/avatar/find.mjs 鐵匠\nnode scripts/avatar/find.mjs avatar@2/M11\nnode scripts/avatar/find.mjs legacy@0.2/M11</pre>查無結果會回傳 1，來源不明的短碼會回傳 2。沒有 Node 可直接讀清冊。' +
      link(base + 'README.md', '接入說明') +
      '</div>'
    const update = () => {
      $('#prompt').textContent = aiTask($('#task').value)
    }
    $('#task').onchange = update
    update()
    $('#give').onclick = () => copy($('#prompt').textContent)
  } else if (key === 'about') {
    info.innerHTML =
      '<h2>版本、來源與授權</h2><section class="panel"><h3>AVATAR v' +
      data.avatar +
      ' ・ 清冊格式 ' +
      data.schema +
      '</h3><p>主線 ' +
      data.clips.length +
      ' 段動畫，另有 ' +
      data.legacy.length +
      ' 筆歷史描述。' +
      data.assets.length +
      ' 份模型與裝備檔含遠距版本和跨庫參考。各版本的來源與檔案指紋見詳情。</p><p>「需綁骨」「待轉骨檢查」表示尚缺工作。可預覽只代表有實檔，未保證全部動作可用。作者或權利不明時，請先核對再重用。</p>' +
      link('LICENSE', '專案授權') +
      '　' +
      link('docs/demos/floor-001/models/player-run.md', '預設角色與動捕來源') +
      '　' +
      link('docs/demos/floor-010/models/vinish-CREDITS.txt', '第 010 層署名') +
      '</section><h3>近期更新</h3><div class="panel">' +
      [...rows.filter((x) => x.info.updated), { title: '動作庫', info: data.library }]
        .sort((x, y) => y.info.updated.localeCompare(x.info.updated))
        .slice(0, 10)
        .map(
          (x) =>
            '<p>' +
            x.info.updated +
            '　<a href="' +
            repo +
            'commit/' +
            x.info.revision +
            '">' +
            esc(x.title) +
            '</a>　' +
            esc(x.info.contributor) +
            '</p>',
        )
        .join('') +
      '</div>'
  } else {
    info.innerHTML =
      '<h2>製作中心</h2><p>先查同類資源與原作者，再決定重用、轉換或製作。指南連結開啟專案原檔。</p><div class="flow">' +
      rows
        .filter((x) => x.type === 'guide')
        .map(
          (x, i) =>
            '<section class="panel"><h3>' +
            String(i + 1).padStart(2, '0') +
            '　' +
            esc(x.title) +
            '</h3><p>' +
            esc(x.sub) +
            '</p>' +
            openLink(x) +
            '</section>',
        )
        .join('') +
      '</div><section class="panel"><h3>新增或回報素材</h3><ol><li>先搜尋同名、舊 ID 和遠距版，保留原作者及來源。</li><li>確認單位、角色骨架、貼圖、武器掛點與權利。外觀樣本另查 HCS。</li><li>新增共用模型依 manifest 登記，補清冊來源、搜尋詞與測試；無可用檔案時只提需求。</li><li>跑完下列檢查，再人工看穿模、足底及表情，附 AI 協作紀錄和驗證範圍。</li></ol><pre>node scripts/avatar/build.mjs --write\nnode scripts/avatar/build.mjs\nnode --test docs/shared/avatar/tests/*.test.mjs\nnode scripts/avatar/smoke.mjs\npython3 scripts/validate_integration.py</pre>' +
      link('CONTRIBUTING.md', '投稿流程') +
      '　' +
      link('AI_COLLABORATION.md', 'AI 協作') +
      '　<a href="' +
      repo +
      'issues/new">回報問題</a></section><section class="panel"><h3>待製作及驗證</h3><p>首批可補登 NPC 蒙皮、服裝相容紀錄與舊動作的轉換證據。候選需另驗時序與動作語義。</p><div class="row">' +
      rows
        .filter((x) => x.info.check === 'needs-rig')
        .map(openLink)
        .join('') +
      '</div><a href="#old">檢視歷史代碼</a></section>'
  }
}
const facts = (items) =>
  '<dl class="facts">' +
  items
    .filter(([_, v]) => v != null && v !== '')
    .map(([k, v]) => '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>')
    .join('') +
  '</dl>'
function related(x) {
  const keys = {
    ShieldGuard: 'paladin_shield',
    ShieldBash: 'paladin_shield',
    IaidoSlash: 'crimson_katana',
    RapierFlurry: 'lambent_light',
    AxeHeavyCleave: 'battleaxe',
    UseCrystal: 'polyhedron_crystal',
  }
  if (x.type === 'motion')
    return rows.filter(
      (r) =>
        (r.info.preset && r.info.preset === keys[x.info.name]) ||
        ['player-run', 'player_swordsman'].includes(r.key) ||
        (x.info.name === 'BlacksmithHammer' && r.key.includes('blacksmith')),
    )
  if (x.type === 'old') return rows.filter((r) => r.type === 'motion' && r.info.name === x.info.target)
  if (x.type === 'gear')
    return rows.filter((r) => r.type === 'motion' && x.info.preset && keys[r.info.name] === x.info.preset)
  if (x.type === 'model')
    return rows.filter(
      (r) =>
        r.type === 'motion' &&
        (x.key.includes('blacksmith')
          ? ['BlacksmithHammer', 'TalkPoint']
          : x.key.includes('guard')
            ? ['ShieldGuard', 'ShieldBash']
            : ['Idle', 'Walk', 'Run']
        ).includes(r.info.name),
    )
  return []
}
const titleOf = (a) => (a.updated ? a.contributor + ' · ' + a.updated : '待確認')
function details(x) {
  const a = x.info
  if (x.type === 'guide')
    return '<p>' + esc(a.note) + '</p>' + a.paths.map((p) => '<p>' + link(p) + '</p>').join('')
  if (x.type === 'look')
    return (
      '<p>第 056 層外觀參數，僅供格式討論。尚無獨立服裝 GLB。</p>' +
      link('docs/demos/floor-056/hcs-share/npc-examples.json', '原始範例') +
      '<pre>' +
      esc(
        JSON.stringify(
          { 身形: a.body, 膚色: a.skin, 臉部: a.face, 髮型: a.hair, 服裝: a.outfit, 配件: a.accessories },
          null,
          2,
        ),
      ) +
      '</pre>'
    )
  if (x.type === 'old') {
    const r = resolveMotion(data, x.key)
    return (
      '<p>僅供歷史追溯，不會自動播放。即使同名，仍需確認時序及相容性。</p>' +
      facts([
        ['舊碼', x.key],
        ['舊版時長', a.frames + ' 格 / 60 Hz'],
        ['起訖', a.start + ' → ' + a.end],
        ['主線同碼', a.sameCode || '無'],
        ['語義候選', r.candidate || '無可靠替代'],
      ])
    )
  }
  if (x.type === 'motion')
    return (
      facts([
        ['完整識別', a.key],
        ['v2 短碼', a.id || '僅用片名'],
        ['類別', x.group],
        ['時長', a.duration.toFixed(3) + ' 秒 · ' + x.status],
        ['骨架', '預設 46 骨 / 11 骨程序降級'],
        ['手持', a.bareHands ? '自動收武器' : '依形態及掛點檢查'],
        [
          '視覺事件',
          a.cue
            ? a.cue.events.map((e) => e.name + ' @ ' + e.frame + '/' + a.cue.fps + 's').join('、')
            : '未定義',
        ],
        ['庫檔提交', titleOf(data.library)],
      ]) +
      '<pre>avatar.playAction(' +
      esc(JSON.stringify(a.name)) +
      ')</pre><p>下載為整份動作庫。不同骨架需另行驗證。' +
      link(base + 'README.md', '使用說明') +
      '</p>'
    )
  const skin = a.skins[0]
  const note = {
    'needs-rig': '原檔沒有蒙皮，需先綁骨。',
    'needs-retarget-review': '請核對缺骨、骨架父鏈與靜止姿勢。',
    'hierarchy-match-only': '符合骨架父鏈，仍需驗衣物和武器。',
    'procedural-11': '原檔無蒙皮，經載入器產生 11 骨。',
    'external-reference': '已登記 boss_sakuga_rigged。非人形，尚未確認重用權利。',
  }[a.check]
  return (
    '<p>' +
    esc(note || '裝備需確認握柄、掛點及角色比例。') +
    '</p>' +
    facts([
      ['資源', a.en],
      ['檔案', format(a.bytes) + ' · ' + a.triangles.toLocaleString() + ' 三角面'],
      ['材質數', a.materials],
      ['目標高度', a.height ? a.height + ' m' : null],
      ['關節', skin?.joints],
      ['缺少骨位', skin?.missing.join('、')],
      ['父鏈差異', skin?.wrongParent.join('、')],
      ['表情', a.expressions.join('、')],
      ['內嵌動畫', a.animations.join('、')],
      ['預設', a.preset],
      ['遠距版', x.low && format(x.low.bytes) + ' · ' + x.low.triangles.toLocaleString() + ' 三角面'],
      ['最近提交', titleOf(a)],
      ['來源聲明', a.license || '授權待核對'],
    ]) +
    '<div id="mount"></div>' +
    (a.sheet ? '<a class="btn" target="_blank" href="' + file(a.sheet) + '">設定圖 ↗</a> ' : '') +
    (a.path.includes('/vinish-')
      ? link('docs/demos/floor-010/models/vinish-CREDITS.txt', 'vinish.dev 署名及修改紀錄')
      : '')
  )
}
function show(x) {
  stop()
  const seq = token
  current = x
  const a = x.type === 'motion' ? data.library : x.info
  const has = !!a.path && x.type !== 'ref'
  if (!dlg.open) lastFocus = document.activeElement
  const links = related(x)
  const dl = (v, label) =>
    '<a class="btn" download="' +
    esc(v.path.split('/').at(-1)) +
    '" href="' +
    file(v.path) +
    '">' +
    label +
    '</a>'
  const source = a.path
    ? '<details><summary>來源、版本與 SHA-256</summary>' +
      [a, x.low]
        .filter(Boolean)
        .map(
          (r) =>
            '<p>' +
            link(r.path) +
            '</p><code>' +
            r.sha256 +
            '</code>' +
            (r.revision
              ? '<p><a href="' + repo + 'commit/' + r.revision + '">' + r.revision + '</a></p>'
              : ''),
        )
        .join('') +
      link('LICENSE', '專案授權') +
      '</details>'
    : ''
  $('#inside').innerHTML =
    (has
      ? '<div class="stage"><div class="viewport">讀取 3D 資源…</div><div class="tools"></div></div>'
      : '') +
    '<div class="data ' +
    (!has ? 'solo' : '') +
    '"><span class="tag">' +
    types[x.type] +
    ' / ' +
    x.status +
    '</span><h2 id="title">' +
    esc(x.title) +
    '</h2><div class="row"><button id="copy" class="primary">' +
    icon('copy') +
    '複製給 AI</button>' +
    (has
      ? dl(a, x.type === 'motion' ? '動作庫 GLB' : '原始 GLB') + (x.low ? dl(x.low, '遠距 GLB') : '')
      : '') +
    '</div>' +
    details(x) +
    (links.length
      ? '<h3>相關資源</h3><p class="muted">關聯供選材參考，不代表已確認相容。</p><div class="row">' +
        links.map(openLink).join('') +
        '</div>'
      : '') +
    source +
    '<details><summary>AI 接入摘要</summary><pre>' +
    esc(packet(data, x)) +
    '</pre></details></div>'
  if (!dlg.open) dlg.showModal()
  dlg.scrollTop = 0
  $('#copy').onclick = () => copy(packet(data, x))
  if (has)
    import('./viewer.mjs')
      .then(({ mount }) => {
        if (token === seq) cleanup = mount($('.stage'), data, x, file)
      })
      .catch((e) => {
        if (token === seq) $('.viewport').textContent = '無法啟動 3D。仍可查詢右側資料。'
        console.error(e)
      })
}
function close() {
  stop()
  dlg.close()
  current = null
  history.replaceState(null, '', location.pathname + location.search + (baseHash || '#home'))
  lastFocus?.focus({ preventScroll: true })
}
$('#close').onclick = close
dlg.oncancel = (e) => {
  e.preventDefault()
  close()
}
dlg.onclick = (e) => {
  if (e.target === dlg) {
    const r = dlg.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
}
function route() {
  let key = location.hash.slice(1) || 'home'
  if (key.startsWith('item/')) {
    let x
    try {
      x = index.get(decodeURIComponent(key.slice(5)))
    } catch {}
    if (x) {
      if (!$('#cards .card')) render()
      show(x)
      return
    }
    key = 'home'
    msg('查無資源')
  }
  if (dlg.open) {
    stop()
    dlg.close()
    current = null
  }
  baseHash = '#' + key
  const more = ['ai', 'make', 'about'].includes(key)
  $('#hero').hidden = more
  $('#catalogue').hidden = more
  $('#extra').hidden = !more
  document
    .querySelectorAll('nav a')
    .forEach((a) => a.classList.toggle('on', a.hash === (more ? '#' + key : '#home')))
  if (more) extra(key)
  else {
    reset()
    if (key === 'old') tab = 'old'
    if (key === 'saved') favOnly = true
    render()
  }
  scrollTo(0, 0)
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a')
  if (!a) return
  if (a.hash.startsWith('#item/') && dlg.open) {
    e.preventDefault()
    history.replaceState(null, '', a.hash)
    route()
  }
  if (a.hash === '#home' && location.hash === '#home') {
    e.preventDefault()
    home()
  }
})
window.addEventListener('hashchange', route)
route()
