// ai_assisted: true · human_reviewed: false
import { annotate, bandNames, bandLabel } from './cost.mjs'
import { sections, fields, siteTitles, modelRows, matchFloors, articles, filter, shelves } from './data.mjs'
import { escape, card, empty, detail, about } from './cards.mjs'
import { icon, emblem } from './icons.mjs'
import { download } from '../trial/packet.mjs'

const $ = id => document.getElementById(id)
const sheet = $('sheet'),
  picker = $('picker')
const views = { ...sections, saved: '我的清單' }
const sort = { id: '圖鑑編號', triangles: '主檔面數由少到多', name: '名稱筆畫', small: '由小到大', large: '由大到小' }
const storage = 'acl:trial:list:v1'
let rows, titles, state, choices, limit, timer
let saved = new Set(),
  notes = {}

function notice(message) {
  clearTimeout(timer)
  $('notice').textContent = message
  timer = setTimeout(() => ($('notice').textContent = ''), 3000)
}
function persist() {
  try {
    localStorage.setItem(storage, JSON.stringify({ saved: [...saved], notes }))
    return true
  } catch {
    notice('無法寫入本機，請先下載交接單。')
    return false
  }
}
function toggle(id, force) {
  if (!saved.has(id) || force) saved.add(id)
  else saved.delete(id)
  const stored = persist()
  draw()
  const b = sheet.querySelector('[data-save]')
  if (b) {
    b.setAttribute('aria-pressed', String(saved.has(id)))
    b.innerHTML = icon('save', 19, saved.has(id))
  }
  return stored
}
function openRow(id) {
  const row = rows.find(x => x.id === id)
  if (!row) return
  sheet.innerHTML = detail(row, saved, notes[id] || '')
  sheet.showModal()
  sheet.scrollTop = 0
  const feedback = $('feedback'),
    file = $('file'),
    memo = $('memo')
  $('keep').onclick = () => {
    notes[id] = memo.value
    feedback.textContent = toggle(id, true) ? '已加入我的清單。' : '無法寫入本機，請先下載交接單。'
  }
  $('handoff').onclick = () => {
    const item = { schema: 'acl/notes/1', work: row.ref, note: memo.value }
    download('ACL-' + row.origin + '-' + id + '.json', JSON.stringify(item, null, 2), 'application/json')
    feedback.textContent = '交接單已送出下載。'
  }
  $('resume').onclick = () => file.click()
  file.onchange = async () => {
    const input = file.files[0]
    file.value = ''
    if (!input) return
    try {
      if (input.size > 8192) throw Error()
      const data = JSON.parse(await input.text())
      if (
        data.schema !== 'acl/notes/1' ||
        data.work !== row.ref ||
        typeof data.note !== 'string' ||
        data.note.length > 800
      )
        throw Error()
      memo.value = data.note
      feedback.textContent = '已載入。確認內容後再儲存。'
    } catch {
      feedback.textContent = '請選擇同一物種、同版的交接單。'
    }
  }
}
function showOptions() {
  const all = { sort: '排序', ...fields }
  choices = { sort: Object.keys(sort) }
  $('options').replaceChildren()
  for (const [key, title] of Object.entries(all)) {
    const label = document.createElement('label')
    label.textContent = title
    const select = document.createElement('select')
    select.id = key
    if (key === 'sort') {
      for (const [value, name] of Object.entries(sort)) select.add(new Option(name, value))
    } else {
      choices[key] = [...new Set(rows.flatMap(r => r[key]).filter(Boolean))]
      select.add(new Option('全部', ''))
      if (key === 'band') choices[key].sort((a, b) => bandNames.indexOf(a) - bandNames.indexOf(b))
      for (const value of choices[key]) {
        select.add(new Option(key === 'band' ? bandLabel(value) : value, value))
      }
    }
    select.onchange = () => {
      if (key === 'sort') state.sort = select.value
      else state.filters[key] = select.value
      update()
    }
    label.append(select)
    $('options').append(label)
  }
  $('options').insertAdjacentHTML('beforeend', '<button data-reset>清除條件</button>')
}
function switchView(view) {
  if (view !== state.view) {
    state.view = view
    update(true)
    $('results').focus({ preventScroll: true })
  }
}
function update(push = false) {
  const { view, floor, q, sort, filters } = state
  const params = new URLSearchParams({ v: view })
  for (const [key, value] of Object.entries({ floor, q, sort, ...filters })) {
    if (value && !(key === 'sort' && value === 'id')) params.set(key, value)
  }
  history[push ? 'pushState' : 'replaceState'](null, '', '#' + params)
  restore()
}
function restore() {
  const params = new URLSearchParams(location.hash.slice(1))
  const view = params.get('v'),
    floor = params.get('floor')
  state = {
    view: Object.hasOwn(views, view) ? view : 'library',
    floor: titles.has(floor) ? floor : '',
    q: (params.get('q') || '').slice(0, 80),
    filters: {},
    sort: 'id',
  }
  for (const [key, values] of Object.entries(choices)) {
    const v = params.get(key)
    $(key).value = values.includes(v) ? v : key === 'sort' ? 'id' : ''
    if (key === 'sort') state.sort = $(key).value
    else if ($(key).value) state.filters[key] = $(key).value
  }
  if ($('query').value !== state.q) $('query').value = state.q
  limit = 12
  draw()
}
function draw() {
  const { view, floor, q, filters } = state
  const matches = filter(rows, state)
  const all = { ...shelves(matches), saved: matches.filter(row => saved.has(row.id)) }
  const result = all[view]
  $('heading').textContent = views[view]
  document.title = views[view] + ' · ACL'
  $('title').textContent =
    view === 'library' ? '跨層正式驗收' : view === 'working' ? '開發中' : views[view]
  $('count').textContent = result.length + (view === 'working' || view === 'saved' ? ' 筆' : ' 種')
  $('total').textContent = saved.size
  $('chosen').textContent = floor ? floor + ' 層' : '全塔'
  $('applied').textContent = Object.keys(filters).length || ''
  for (const item of document.querySelectorAll('[data-view]')) {
    if (item.dataset.view === view) item.setAttribute('aria-current', 'page')
    else item.removeAttribute('aria-current')
  }
  const reset =
    q || Object.keys(filters).length ? '<button class="outline" data-reset>清除條件</button>' : ''
  const noMatches = `<div class="panel no-results"><h3>${floor ? escape(floor + ' 層 · ' + titles.get(floor)) : '找不到符合條件的生物'}</h3>
    <p>${floor ? '這一層目前沒有相符的素材。試放地點不列為適用樓層。' : '可試試其他名稱、棲地或習性。'}</p>
    <div class="actions">${floor ? '<button class="primary" data-floor="">改查全塔</button>' : ''}${reset}</div></div>`
  let html = ''
  if (view === 'library') {
    if (!matches.length) html = noMatches
    else html = empty(all.working, all.guide)
  } else if (!result.length) {
    html = !matches.length || view === 'guide'
      ? noMatches
      : `<div class="panel no-results"><h3>${view === 'saved' ? '目前的清單沒有相符的生物' : '目前沒有相符的開發中作品'}</h3>
      <div class="actions"><button class="primary" data-switch="${all.guide.length ? 'guide' : 'working'}">${all.guide.length ? '查看設計圖鑑' : '查看開發中模型'}</button>${reset}</div></div>`
  } else {
    const featured = view === 'working'
    html = featured ? '<p class="note">「GLB 特性」可選手機候選（主檔 ≤ 20,000 面）。面數只供初篩，請實測同屏效能。逐件核對授權及適用樓層，程式卡依原始碼判讀。</p>' : ''
    html += `<div class="cards">${result
      .slice(0, limit)
      .map(r => card(r, saved, featured))
      .join('')}</div>`
    if (result.length > limit)
      html += `<button id="more" class="outline">繼續瀏覽 · 還有 ${result.length - limit} 筆</button>`
    if (view === 'guide') html += '<p class="note">插畫為概念圖。點選物種可查看原稿、缺件與本機製作紀錄。</p>'
  }
  $('list').innerHTML = html
  if ($('more'))
    $('more').onclick = () => {
      limit += 12
      draw()
    }
}
function listFloors() {
  const ids = matchFloors(titles, $('find').value)
  $('levels').innerHTML =
    ids
      .map(
        id => `<button data-floor="${id}" aria-pressed="${id === state.floor}">
    <b>${id}</b>${escape(titles.get(id))}<small>${rows.filter(r => r.floors.includes(id)).length} 筆素材</small></button>`
      )
      .join('') || '<p>沒有相符的樓層。</p>'
}
function bind() {
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-view]')
    if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault()
      switchView(link.dataset.view)
      return
    }
    const b = event.target.closest('button')
    if (!b) return
    const d = b.dataset
    if ('close' in d) return b.closest('dialog').close()
    if ('floor' in d) {
      state.floor = d.floor
      picker.close()
      update()
      return
    }
    if ('reset' in d) {
      state.q = ''
      state.filters = {}
      state.sort = 'id'
      update()
      return
    }
    if (d.switch) return switchView(d.switch)
    if (d.save) return toggle(d.save)
    if (d.open) return openRow(d.open)
    if ('about' in d || ['about', 'credits'].includes(b.id)) {
      sheet.innerHTML = about()
      sheet.showModal()
      sheet.scrollTop = 0
    }
  })
  $('query').oninput = e => {
    state.q = e.target.value
    update()
  }
  $('floors').onclick = () => {
    $('find').value = ''
    listFloors()
    picker.showModal()
    picker.scrollTop = 0
  }
  $('find').oninput = listFloors
  $('refine').onclick = () => {
    $('options').hidden = !$('options').hidden
    $('refine').setAttribute('aria-expanded', String(!$('options').hidden))
  }
  window.addEventListener('hashchange', restore)
  window.addEventListener('keydown', e => {
    if (e.key === '/' && !e.target.matches('input,select,textarea') && !sheet.open && !picker.open) {
      e.preventDefault()
      $('query').focus()
    }
  })
}
async function start() {
  $('emblem').innerHTML = emblem
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
  const [levels, draft, index, models] = await Promise.all(
    ['../floors-data.json', 'catalog/monsters.md', 'catalog/entries.json', 'catalog/models.json'].map(async path => {
      const response = await fetch(path)
      if (!response.ok) throw Error('找不到 ' + path)
      return response.text()
    })
  )
  titles = siteTitles(JSON.parse(levels))
  rows = [...articles(draft, JSON.parse(index)), ...modelRows(JSON.parse(models))]
  try {
    const response = await fetch('registry/registry.json')
    if (!response.ok) throw Error()
    annotate(rows, (await response.json()).assets)
  } catch {
    notice('清冊讀取失敗，暫無面數及驗收資訊。請查作品來源。')
  }
  try {
    const local = JSON.parse(localStorage.getItem(storage))
    for (const { id } of rows) {
      if (Array.isArray(local?.saved) && local.saved.includes(id)) saved.add(id)
      if (typeof local?.notes?.[id] === 'string') notes[id] = local.notes[id].slice(0, 800)
    }
  } catch {
    notice('無法取得本機清單，仍可瀏覽素材。')
  }
  showOptions()
  bind()
  restore()
  for (const id of ['refine', 'floors', 'query']) $(id).disabled = false
  document.body.dataset.ready = 'yes'
}
start().catch(error => {
  $('title').textContent = '無法讀取素材庫'
  $('list').textContent = error.message + ' 請從專案根目錄啟動本機 HTTP 伺服器，確認圖鑑和索引為同一版本。'
  document.body.dataset.ready = 'failed'
})
