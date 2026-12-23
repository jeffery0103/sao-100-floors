import * as T from './three.module.min.js'
import { catActions } from './cats.js'
import { fogDensity } from './lighting.js'
import { englishUI, linkOptions } from './options.js'
import { landmarks, surveys } from './places.js'
import { railMap } from './travel.js'

const $ = (s) => document.querySelector(s),
  { sin, cos } = Math,
  V = T.Vector3

// Walking, flying, the aerial map and the cat close-ups share one camera. state is
// the pose and the held input; controls.js writes it and the main loop reads it.
export function cameraModes({ scene, cam, twilight, prior, cats, cueJump, ground, outer }) {
  const { free, landmarkAt } = ground
  const state = {
    yaw: 0,
    pitch: 0,
    pos: new V(),
    air: false,
    hidden: false,
    flying: false,
    keys: {},
    joy: [0, 0],
    drag: null,
    lift: 0,
    active: 0,
    closeCat: -1,
    orbit: 0.78,
    elev: 0.154,
  }
  const tabs = [...document.querySelectorAll('#places button')]
  const catButton = document.createElement('button'),
    catLabel = document.createElement('button'),
    catJump = document.createElement('button'),
    catTools = document.createElement('nav')
  catTools.id = 'catTools'
  catJump.id = 'catJump'
  catJump.title = 'J'
  catJump.onclick = () => cueJump(cats[state.closeCat])
  catLabel.setAttribute('aria-label', englishUI ? 'Next cat' : '下一隻貓')
  catButton.id = 'catButton'
  catButton.title = 'C'
  catLabel.id = 'catLabel'
  $('#air').after(catButton)
  catTools.append(catLabel, catJump)
  document.body.append(catTools)
  const hint = $('#hint')
  const standardHint = () =>
    englishUI
      ? 'WASD Move · Drag to look · Shift Run<br>1–9 Places · F Fly · V Views · M Aerial · L Light · H Hide UI'
      : 'WASD 移動　拖曳環視　Shift 快走<br>1–9 切換地點　F 飛行　V 取景　M 鳥瞰　L 時段　H 淨景'
  const galleryLink = $('header a + a')
  const gallery = new URL('./showcase.html', location.href)
  gallery.search = linkOptions().toString()
  if (englishUI) {
    galleryLink.textContent = 'Asset gallery'
  }
  catButton.textContent = englishUI ? 'Cats' : '看貓'
  catTools.hidden = true
  function inspectCat(index = 0) {
    mode(false)
    state.closeCat = (index + cats.length) % cats.length
    const cat = cats[state.closeCat]
    cat.clearance = undefined
    cat.follow = cat.root.position.clone()
    // Watch from the open side of the bench or aisle. Keep this bearing when the cat turns.
    state.orbit = cat.home.perch?.view ?? 0.65
    state.elev = 0.24
    const link = new URL(gallery)
    link.searchParams.set('cat', state.closeCat)
    galleryLink.href = link + '#cat'
    $('#walk').classList.remove('on')
    catButton.classList.add('on')
    $('#stick').style.visibility = 'hidden'
    catTools.hidden = state.hidden
    catCamera(0)
    hint.innerHTML = englishUI
      ? 'Drag to orbit · ← → Switch cats · J Jump<br>C Walk · L Light · H Hide UI'
      : '拖曳環視　← → 切換貓咪　J 跳躍<br>C 步行　L 時段　H 淨景'
  }
  const followTarget = new V()
  function catCamera(dt) {
    const cat = cats[state.closeCat], { home, act, follow: p } = cat
    const action = catActions[act][englishUI ? 1 : 0]
    const caption = englishUI ? `${home.en} · ${home.areaEn} · ${action}  ›` : `${home.name} · ${home.area} · ${action}　›`
    if (catLabel.textContent !== caption) catLabel.textContent = caption
    const prompt = home.perch ? cat.perched ? ['跳下來','Jump down'] : ['跳上去','Jump up'] : ['撲蝶','Pounce']
    const label = cat.requested ? (englishUI ? 'Ready…' : '準備中…') : prompt[englishUI ? 1 : 0]
    if (catJump.textContent !== label) catJump.textContent = label
    catJump.disabled = !!(cat.jump || cat.requested)
    // Wide shots hold the arc in view. On phones follow the moving cat
    // more closely so neither end of the leap leaves the narrow frame.
    const portrait = cam.aspect < 0.85
    const target = followTarget.copy(cat.root.position)
    if (cat.jump) {
      const { from, to } = cat.jump
      target.set((from.x + to.x) / 2, (from.y + to.y) / 2 + 0.23, (from.z + to.z) / 2)
      if (portrait) target.lerp(cat.root.position, 0.7)
    }
    p.lerp(target, 1 - Math.exp(-dt * (portrait ? 13 : 7)))
    const gaze = state.orbit
    const radius = cat.jump ? 2.15 : cat.perched ? 1.38 : 1.48 * cat.size
    cat.radius = T.MathUtils.lerp(cat.radius ?? radius, radius, 1 - Math.exp(-dt * 6))
    const R = cat.radius
    let dx = R * sin(gaze),
      dz = R * cos(gaze)
    let limit = 1
    for (let i = 1; i <= 15; i++)
      if (!cat.jump && !cat.perched && !free(p.x + (dx * i) / 15, p.z + (dz * i) / 15)) {
        limit = Math.max(0.39, (i - 1) / 15)
        break
      }
    cat.clearance =
      cat.clearance === undefined
        ? limit
        : Math.min(limit, cat.clearance + (limit - cat.clearance) * (1 - Math.exp(-dt * 5)))
    const d = cat.clearance
    const rise = portrait ? 0.32 : 0
    cam.position.set(p.x + dx * d, p.y + 0.285 * cat.size + R * (state.elev + rise) + (1 - d) * 0.72, p.z + dz * d)
    cam.lookAt(p.x, p.y + 0.249 * cat.size, p.z)
  }
  catLabel.onclick = () => inspectCat(state.closeCat + 1)
  catButton.onclick = () => (state.closeCat < 0 ? inspectCat() : mode(false))
  function select(i) {
    state.active = i
    tabs.forEach((b, k) => b.classList.toggle('on', i === k))
  }
  // Walk mode always restores the last safe position on the paving or bridge.
  let walkYaw = 0,
    walkPitch = 0
  const flyButton = $('#fly'),
    vertical = $('#vertical')
  let survey = -1
  const surveyButton = document.createElement('button')
  surveyButton.id = 'survey'
  surveyButton.title = 'V'
  surveyButton.textContent = englishUI ? 'Scenic view' : '取景'
  surveyButton.hidden = true
  vertical.before(surveyButton)
  const flightHints = () =>
    englishUI
      ? 'WASD Fly · Drag to look · Shift Boost<br>E Rise · Q Descend · V Scenic view · F Walk'
      : 'WASD 飛行　拖曳環視　Shift 加速<br>E 上升　Q 下降　V 取景　F 返回步行'
  function nextSurvey() {
    if (!state.flying) flyMode()
    survey = (survey + 1) % surveys.length
    const [x, y, z, a, p, name, label] = surveys[survey]
    cam.position.set(x, y, z)
    state.yaw = survey === 0 && cam.aspect < 1 ? -1.69 : a
    state.pitch = p
    surveyButton.textContent = (englishUI ? label : name) + '  ›'
    prior.makeScale(0, 0, 0)
  }
  surveyButton.onclick = nextSurvey

  function flyMode() {
    if (state.flying) {
      mode(false)
      return
    }
    const view = cam.getWorldDirection(new V())
    mode(false)
    walkYaw = state.yaw
    walkPitch = state.pitch
    state.yaw = Math.atan2(-view.x, -view.z)
    state.pitch = Math.asin(T.MathUtils.clamp(view.y, -1, 1))
    state.flying = true
    $('#walk').classList.remove('on')
    flyButton.classList.add('on')
    vertical.hidden = state.hidden
    surveyButton.hidden = state.hidden
    hint.innerHTML = flightHints()
  }
  flyButton.onclick = flyMode
  window.addEventListener('resize', () => {
    if (state.air) map.frame()
  })
  function mode(a) {
    if (state.flying) {
      state.yaw = walkYaw
      state.pitch = walkPitch
    }
    state.flying = false
    state.lift = 0
    vertical.hidden = true
    surveyButton.hidden = true
    flyButton.classList.remove('on')
    hint.innerHTML = a ? (englishUI ? 'Click to travel · M Walk' : '九區全圖　點選地面移動　M 返回') : standardHint()
    state.closeCat = -1
    galleryLink.href = gallery
    catTools.hidden = true
    catButton.classList.remove('on')
    state.air = a
    $('#air').classList.toggle('on', state.air)
    $('#walk').classList.toggle('on', !state.air)
    $('#stick').style.visibility = a ? 'hidden' : ''
    map.pins.hidden = !a || state.hidden
    scene.fog.density = fogDensity(a, twilight.value)
    state.joy = [0, 0]
    if (state.air) map.frame()
  }
  function warp(i) {
    if (!outer().stops && i) return
    mode(false)
    prior.makeScale(0, 0, 0)
    const [x, z, y, p] = landmarks[i]
    state.pos.set(x, 1.62, z)
    state.yaw = y
    state.pitch = p
    select(i)
  }
  function visit(x, z, angle = 0, tilt = -0.09) {
    mode(false)
    state.pos.set(x, 1.62, z)
    state.yaw = angle
    state.pitch = tilt
    select(landmarkAt(x, z))
  }
  tabs.forEach((b, i) => (b.onclick = () => warp(i)))
  $('#air').onclick = () => mode(true)
  $('#walk').onclick = () => mode(false)
  function toggle() {
    state.hidden = !state.hidden
    map.pins.hidden = !state.air || state.hidden
    vertical.hidden = state.hidden || !state.flying
    surveyButton.hidden = state.hidden || !state.flying
    catTools.hidden = state.hidden || state.closeCat < 0
    for (let s of ['header', 'footer', '#stick']) $(s).hidden = state.hidden
    document.querySelectorAll('header,footer,#stick').forEach((e) => (e.style.display = state.hidden ? 'none' : ''))
  }
  $('#hide').onclick = toggle
  // Open one survey view by its place in the list.
  function openSurvey(i) {
    survey = i - 1
    nextSurvey()
  }
  function resetControls() {
    state.keys = {}
    state.drag = null
    state.joy = [0, 0]
    state.lift = 0
  }
  const map = railMap(cam, visit)
  return {
    state, tabs, standardHint, mode, select, warp, visit, inspectCat, catCamera,
    flyMode, nextSurvey, openSurvey, toggle, resetControls,
  }
}
