import {frameMeter} from './frame-meter.js'
import { setupPlan } from './plan.js'
import { coastalCats } from './cats.js'
import * as T from './three.module.min.js'
import { fleet } from './fleet.js'
import { coastLight, createCityLight, setupLighting, loadEnvironment } from './lighting.js'
import { buildAir } from './air.js'
import { keeper } from './mio.js'
import {stage, milestone, paint, pause, progressive, prebuilt, districtData} from './startup.js'
import {debug, englishUI, requestedHour, requestedView, requestedCat, destination, statsRequested, settingsRequested} from './options.js'
import {lightingPanel} from './lighting-panel.js'
import {paintLamplight} from './lamplight.js'
import {windClock} from './assets/wind.js'
import {chimneySmoke} from './assets/smoke.js'
import {createTown} from './town-scene.js'
import {bakeDistrict,loadLimewash} from './assets/materials/building.js'
import {prepareMaterials} from './materials.js'
import {linkPrograms} from './programs.js'
import {createGround} from './ground.js'
import {surveys} from './places.js'
import {cameraModes} from './camera.js'
import {setupTravel, transport} from './travel.js'
import {bindControls, WALK_SPEED} from './controls.js'
import {materialPreview} from './material-preview.js'

stage('navigation and modules')
const $ = (s) => document.querySelector(s),
  V = T.Vector3
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(63, 1, 0.065, 1200)
let r
try {
  r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
} catch (e) {
  $('#err').textContent = englishUI
    ? 'WebGL 2 is unavailable. Enable hardware acceleration and reload.'
    : '此瀏覽器無法啟動 WebGL 2。請開啟硬體加速，再重新載入。'
  throw e
}
document.body.prepend(r.domElement)
const resize = () => {
  cam.aspect = innerWidth / innerHeight
  cam.fov = cam.aspect < 1 ? 78 : 62
  cam.updateProjectionMatrix()
  r.setPixelRatio(Math.min(1.55, devicePixelRatio, 2000 / innerWidth))
  r.setSize(innerWidth, innerHeight)
}
resize()
window.onresize = resize
const limewash=loadLimewash()
loadEnvironment(scene)
await paint()
const town = await createTown(scene, cam, name => (stage(name), paint()), createCityLight())
const {populate, foliage, coast, trees, garden, batches, twilight, texture, rnd,
  sky, water, dust, prior, mirrorCam, reflect,
  animateDistricts, animateHarbour, seaBreeze} = town
const lighting = setupLighting(scene, cam, r, twilight, sky, water)
const {setHour, districtShadows} = lighting
let extension = {free:()=>false, height:()=>0, animate:()=>{}}
const loading = {pause, prebuilt, districtData}
if (!progressive) extension = await populate(loading)
foliage()
stage('foliage')
const sail = fleet({ T, scene, texture, twilight })
const {emitOuter, bounce, roughStone} = prepareMaterials(scene, town, stage)
await limewash
bakeDistrict(scene)
paintLamplight(scene, town.detail.groups)
let smoke
// Every third house keeps a stove. Light them again once the outer streets stand.
function lightStoves() {
  if (smoke) { scene.remove(smoke); smoke.dispose() }
  smoke = chimneySmoke({scene, twilight, chimneys: coast.kit.chimneys.filter((_, i) => i % 3 === 0)})
}
lightStoves()
let hour = 0
// The button names the light it switches to.
const lightLabel = () => (englishUI ? ['Dusk', 'Night', 'Day'] : ['黃昏', '夜晚', '白晝'])[hour]
function changeLight(next = (hour + 1) % 3) {
  hour = next
  setHour(hour, state.air)
  panel.setDusk(hour > 0)
  prior.makeScale(0, 0, 0)
  $('#light').classList.toggle('on', hour > 0)
  $('#light').textContent = lightLabel()
}
$('#light').onclick = () => changeLight()
const ground = createGround(town, () => extension)
// Ground routes obey pedestrian clearance. Only authored jumps cross furniture.
const { cats, animateCats, syncHerd, cueJump } = coastalCats({
  T, scene, cam, rnd,
  walkable: (x, z) => ground.free(x, z) && ground.surfaceY(x, z) < 0.05,
})
const view = cameraModes({ scene, cam, twilight, prior, cats, cueJump, ground, outer: () => extension })
const { state, tabs, warp, visit, resetControls } = view
const panel = lightingPanel(englishUI, resetControls, values => {
  lighting.updateSettings(values)
  prior.makeScale(0,0,0)
})
const comparisons = debug
  ? materialPreview({ ground: town.ground, roughStone, bounce, openSurvey: view.openSurvey })
  : new Map()
const plan = setupPlan(() => state.flying ? cam.position : state.pos, resetControls, englishUI)
const mio = keeper(T, englishUI, twilight)
const offerTransport = transport(view)
// A thin beam returns to the chair beside the square after the trial.
const beacon = new T.Mesh(
  new T.CylinderGeometry(0.11, 0.04, 1, 12),
  new T.MeshBasicMaterial({ color: 0xffe38e, transparent: true, opacity: 0.38, depthWrite: false, blending: T.AdditiveBlending }),
)
const lantern = new V(116, 26, 218), chair = new V(6, 0.8, 8)
beacon.position.lerpVectors(lantern, chair, 0.5)
beacon.scale.y = lantern.distanceTo(chair)
beacon.quaternion.setFromUnitVectors(new V(0, 1, 0), lantern.clone().sub(chair).normalize())
scene.add(beacon)
// While building districts, render on input instead of submitting an
// identical camera view after every yield. Resume animation on publication.
let assembling = false, firstFrame = true
const loadingCamera = new T.Matrix4()
let last = performance.now()
const meter=frameMeter(r,englishUI,statsRequested,debug,lighting.cascades)
const move = bindControls({
  canvas: r.domElement, cam, view, ground, cats, cueJump, changeLight, comparisons, plan, meter, panel, mio,
})
function tick(now) {
  let t = now * 0.001,
    dt = Math.min(0.09, (now - last) * 0.001)
  last = now
  if (!mio.panel.hidden) {
    meter.begin()
    mio.animate(t, dt, cam)
    illustrate(mio.room)
    meter.end(mio.room)
    requestAnimationFrame(tick)
    return
  }
  beacon.visible = mio.cleared
  if (!state.air && state.closeCat < 0) move(dt)
  if (assembling && state.closeCat < 0 && !r.shadowMap.needsUpdate) {
    cam.updateMatrix()
    if (loadingCamera.equals(cam.matrix) && mirrorCam.aspect === cam.aspect) {
      requestAnimationFrame(tick)
      return
    }
    loadingCamera.copy(cam.matrix)
  }
  meter.begin()
  const walking = !state.hidden && !state.flying && !state.air && state.closeCat < 0
  mio.enter.hidden = !walking || state.active !== 7 || Math.hypot(state.pos.x-116,state.pos.z-218) >= 13
  offerTransport(walking)
  animateCats(t)
  if (state.closeCat >= 0) view.catCamera(dt)
  syncHerd()
  sky.position.copy(cam.position)
  water.material.uniforms.t.value = windClock.value = t
  sail(t)
  animateHarbour(t)
  extension.animate(t, cam)
  seaBreeze(t)
  animateAir(t)
  coast(t, cam)
  animateDistricts(t)
  sky.material.uniforms.t.value = t
  dust.position.y = 0.53 + 0.23 * Math.sin(t * 1.4)
  trees.update(cam)
  town.detail.update(cam)
  if (firstFrame) stage('animation and trees')
  districtShadows(state.air, state.flying, extension)
  reflect(r, state.air, state.flying)
  const reflectionTriangles=r.info.render.triangles
  if (firstFrame) stage('reflections and shadows')
  illustrate(scene)
  meter.end(scene,reflectionTriangles)
  firstFrame = false
  requestAnimationFrame(tick)
}
const animateAir = buildAir({ T, scene, cam, renderer: r, twilight })
if (requestedHour > 0) changeLight(requestedHour)
const illustrate = coastLight(r, cam, twilight, lighting.settings, town.noiseField, sky.material.uniforms.t)
warp(0)
if (progressive) {
  for (const tab of tabs.slice(1)) tab.disabled = true
}
stage('lighting and controls')
await paint()
trees.update(cam)
town.detail.update(cam)
await linkPrograms(r,scene,cam)
stage('shader programs')
last = performance.now()
tick(last)
assembling = progressive
loadingCamera.copy(cam.matrix)
stage('main render submission')
$('#err').remove()
// Let the first frame reach the compositor before starting outer districts.
await new Promise(resolve=>requestAnimationFrame(resolve))
milestone('playable')
function openLinkedSettings() {
  if (settingsRequested()) panel.show()
}
window.addEventListener('hashchange', openLinkedSettings)
openLinkedSettings()
if (progressive) {
  batches.clear()
  garden.clear()
  try {
    extension = await populate(loading)
  } catch (error) {
    assembling = false
    throw error
  }
  foliage()
  stage('outer foliage')
  await pause()
  emitOuter()
  bakeDistrict(scene)
  paintLamplight(scene, town.detail.groups)
  lightStoves()
  await linkPrograms(r,scene,cam)
  stage('outer programs')
  for (const tab of tabs) tab.disabled = false
  assembling = false
  stage('outer instances')
  r.shadowMap.needsUpdate = true
  prior.makeScale(0,0,0)
  await new Promise(resolve=>requestAnimationFrame(resolve))
}
milestone('complete')
setupTravel(extension.stops, visit)
// ?debug exposes the camera for layout checks and screenshots.
if (debug)
  window.f041 = {
    lighting,
    renderStats:r.info.render,
    detailStats:town.detail.stats,
    walkSpeed: WALK_SPEED,
    treeCounts: trees.counts,
    stops: extension.stops,
    districtStats: extension.stats,

    cam,
    pos: state.pos,
    warp,
    ...ground,
    cats,
    animateCats,
    animateAir,
    hills: coast.kit.hills,
    solids: coast.kit.solids,
    look(x, y, z, a, p) {
      if (!state.flying) view.flyMode()
      cam.position.set(x, y, z)
      state.yaw = a
      state.pitch = p
    },
  }
$('#err')?.remove()
const back = document.querySelector('header a')
if (back) back.href = (englishUI ? '../../en/' : '../../') + '?floor=41#atlas'
if (englishUI) {
  document.documentElement.lang = 'en'
  if (back) back.setAttribute('aria-label', 'Return to the atlas')
  if (back) back.firstElementChild.textContent = '‹ 041  /  Atlas'
  ;['Walk', 'Fly', 'Aerial', 'Cats', lightLabel(), 'Hide UI'].forEach(
    (label, i) => (document.querySelectorAll('header nav:first-of-type button:not(#lighting-open)')[i].textContent = label),
  )
  ;['Gate', 'Sanctuary', 'Temple', 'Windmill', 'Springs', 'Observatory', 'Monastery', 'Lighthouse', 'Theatre'].forEach(
    (label, i) => (tabs[i].lastChild.textContent = label),
  )
  $('#hint').innerHTML = view.standardHint()
}
// Stable links to inspection views also work without exposing the debug camera.
const viewIndex = surveys.findIndex(view => view[7] === requestedView)
const requestedStop = extension.stops.find(([name]) => name === destination)
if (requestedCat !== null && cats[requestedCat]?.home) view.inspectCat(Number(requestedCat))
else if (requestedStop) visit(...requestedStop.slice(1))
else if (requestedView === 'map') view.mode(true)
else if (viewIndex >= 0) view.openSurvey(viewIndex)
