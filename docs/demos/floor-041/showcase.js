import * as T from './three.module.min.js'
import { residents, catActions } from './cats.js'
import {downloadAlbedo} from './assets/materials/building.js'
import { catalogue as townAssets, components, previewLibrary } from './assets/registry.js'
import { publicModels, publicModel } from './assets/public.js'
import { detailLevel, edges } from './detail.js'
import { levelAt } from './assets/vegetation/trees.js'
import { surfaceAtlas } from './assets/materials/surfaces.js'

const $ = id => document.getElementById(id)
import {linkOptions} from './options.js'
const options = linkOptions(true)
const coast = document.querySelector('header a')
const coastURL = () => './' + (options.size ? '?' + options : '')
coast.href = coastURL()
const surfaces = surfaceAtlas()
const [atlas, limestone, shared] = await Promise.all([
  surfaces.ready, new T.TextureLoader().loadAsync('./assets/limestone.webp').catch(()=>null),
  // The coast's own assets still work when the shared list is missing.
  publicModels().catch(error=>{console.warn(error);return []}),
])
const catalogue = [...townAssets,...shared]
if (limestone) limestone.colorSpace = T.SRGBColorSpace
const stage = $('stage'), get = previewLibrary(surfaces,limestone)
const scene = new T.Scene(), cam = new T.PerspectiveCamera(35,1,0.01,150)
const renderer = new T.WebGLRenderer({alpha:true,antialias:true})
stage.append(renderer.domElement)
const sun = new T.DirectionalLight(0xffefd4,2.45)
sun.position.set(4,9,5)
sun.castShadow = true
sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5})
sun.shadow.normalBias = 0.015
scene.add(sun,new T.HemisphereLight(0xfffefa,0xc6deed,1.35))
// Metal, glaze and glass need surroundings to reflect.
const probe = await new T.TextureLoader().loadAsync('./assets/materials/harbour-probe.webp').catch(()=>null)
if (probe) {
  probe.mapping = T.EquirectangularReflectionMapping
  probe.colorSpace = T.SRGBColorSpace
  scene.environment = probe
  scene.environmentIntensity = .7
}
const stand = new T.Group()
function disc(r,y,h,color) {
  const o = new T.Mesh(new T.CylinderGeometry(r,r,h,96),new T.MeshLambertMaterial({color}))
  o.position.y = y
  o.receiveShadow = true
  stand.add(o)
}
disc(1,-0.07,0.06,0x215065)
disc(1.005,-0.04,0.024,0xdba559)
disc(1,-0.013,0.038,0xf3f1dd)
disc(0.94,0.007,0.005,0xc19550)
disc(0.932,0.01,0.004,0xf8f7eb)
scene.add(stand)
const supportsLOD = item=>item.tree || Object.hasOwn(edges,item.id)
const selected = () => catalogue.find(a=>a.id===location.hash.slice(1).split('/')[0]) || catalogue[0]
let asset = selected(), form = 0, manual = -1, wire = false
let yaw, pitch, zoom, active, scale, target, drag, outline
function reset() {
  yaw = asset.id==='cat' ? 0.34 : 0.52
  pitch = 0.29
  zoom = 1
  if (asset.id==='cat-sign') {
    yaw = .12
    pitch = .055
  }
}
function render() {
  const {width,height} = stage.getBoundingClientRect()
  if (!width || !height) return
  renderer.setSize(width,height,false)
  cam.aspect = width/height
  const span = asset.id==='cat' ? (action==='jump' ? 3.55 : 3) : 2.05
  const radius = scale * Math.max(2.55,span/cam.aspect) / zoom
  cam.far = Math.max(150,radius+scale*2)
  cam.updateProjectionMatrix()
  cam.position.set(Math.sin(yaw)*Math.cos(pitch)*radius,target+Math.sin(pitch)*radius,Math.cos(yaw)*Math.cos(pitch)*radius)
  cam.lookAt(0,target,0)
  draw()
}
function draw() {
  const {clientWidth,clientHeight} = renderer.domElement
  outline?.update(1,cam,clientWidth,clientHeight)
  // Flat anime colours burn out under the studio light without tone mapping.
  renderer.toneMapping = outline ? T.NeutralToneMapping : T.NoToneMapping
  renderer.render(scene,cam)
  renderer.toneMapping = T.NoToneMapping
}
function pressed(parent,index) {
  Array.from($(parent).children).forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
}
function lightStage() {
  sun.position.set(4,9,5).multiplyScalar(Math.max(1,scale/4))
  const extent = scale*1.1
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent})
  sun.shadow.camera.far = Math.max(50,scale*6)
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = scale*.004
}
$('albedo').onclick=()=>downloadAlbedo(active,asset.id+'-'+form)
function show() {
  outline = undefined
  $('albedo').hidden=true
  if (asset.id==='cat') return showCat()
  if (asset.shared) return showShared()
  const distance = Number($('distance').value)
  const lod = !supportsLOD(asset) ? 0 : manual!==-1 ? manual : asset.tree ? levelAt(distance) : detailLevel(asset.id,distance)
  $('distance').disabled = manual!==-1
  $('metres').textContent = (manual===-1 ? distance+' m  ·  ' : '')+'LOD '+lod
  pressed('lod',manual+1)
  pressed('forms',form)
  const item = get(asset.id,form,lod)
  if (active) scene.remove(active)
  active = item.model
  $('albedo').hidden=!active.userData.albedo
  scene.add(active)
  active.traverse(o=>{if(o.isMesh) o.material.wireframe=wire})
  const ref = get(asset.id,form,0).size
  target = ref.y*0.45
  scale = Math.max(ref.x,ref.y,ref.z)
  lightStage()
  // Inscribe the full footprint, including the café's outer planters.
  stand.scale.setScalar(Math.max(Math.hypot(ref.x,ref.z)*.52,scale*.36))
  stand.position.y = -0.012*stand.scale.x
  $('height').textContent = item.size.y.toFixed(2)+' m'
  $('tris').textContent = item.triangles.toLocaleString('en-US')
  render()
}
// Shared models download when chosen. Ignore one that arrives after another choice.
let request = 0, motion = 0, mixer
function status(text,retry=false) {
  $('status').hidden = !text
  $('status').firstElementChild.textContent = text
  $('retry').hidden = !retry
}
async function showShared() {
  const ticket = ++request
  cancelAnimationFrame(animation)
  pressed('forms',form)
  if (active) scene.remove(active)
  active = mixer = outline = undefined
  scale = asset.height || 2
  target = scale*.45
  stand.scale.setScalar(scale*.5)
  stand.position.y = -0.012*stand.scale.x
  for (const id of ['height','tris','weight']) $(id).textContent = '…'
  $('motions').hidden = true
  status('載入模型中')
  render()
  let item
  try {
    item = await publicModel(asset,form)
  } catch (error) {
    console.warn(error)
    if (ticket===request) status('無法載入這個模型',true)
    return
  }
  if (ticket!==request) return
  status('')
  const {size,animations} = item
  active = item.model
  outline = item.outline
  scene.add(active)
  paintWire()
  target = size.y*.45
  scale = Math.max(size.x,size.y,size.z)
  lightStage()
  stand.scale.setScalar(Math.max(Math.hypot(size.x,size.z)*.52,scale*.36))
  stand.position.y = -0.012*stand.scale.x
  $('height').textContent = size.y.toFixed(2)+' m'
  $('tris').textContent = item.triangles.toLocaleString('en-US')
  $('weight').textContent = (item.bytes/1048576).toFixed(2)+' MB'
  $('file').href = asset.files[form]
  $('motions').hidden = !animations.length
  $('clips').replaceChildren()
  animations.forEach((clip,i)=>button('clips',clip.name,()=>perform(animations,i)))
  if (animations.length) perform(animations,Math.min(motion,animations.length-1))
  else render()
}
function perform(animations,index) {
  motion = index
  pressed('clips',index)
  mixer?.stopAllAction()
  mixer = new T.AnimationMixer(active)
  mixer.clipAction(animations[index]).play()
  mixer.update(0)
  render()
  cancelAnimationFrame(animation)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let before
  animation = requestAnimationFrame(function turn(now) {
    mixer.update(Math.min(.1,(now-(before ?? now))/1000))
    before = now
    draw()
    animation = requestAnimationFrame(turn)
  })
}
function paintWire() {
  outline?.setLevel(wire ? 'off' : 'desktop')
  active?.traverse(o=>{if(o.isMesh) o.material.wireframe=wire})
}
const thumbnails = new Map()
function thumbnail(id,i) {
  const key = id+i
  if (thumbnails.has(key)) return thumbnails.get(key)
  const {model,size} = get(id,i)
  scene.add(model)
  model.traverse(o=>{if(o.isMesh) o.material.wireframe=false})
  const span = Math.max(size.x,size.y,size.z)
  const view = new T.OrthographicCamera(-0.72,0.72,0.72,-0.72,0.01,Math.max(100,4*span))
  view.zoom = 1/span
  view.updateProjectionMatrix()
  view.position.set(span,span*.8+size.y/2,span*2)
  view.lookAt(0,size.y/2,0)
  renderer.render(scene,view)
  const url = renderer.domElement.toDataURL()
  scene.remove(model)
  thumbnails.set(key,url)
  return url
}
function button(parent,text,click,src) {
  const b = document.createElement('button')
  if (src) {
    const img = new Image()
    img.alt = ''
    img.loading = 'lazy'
    img.src = src
    b.append(img)
  }
  b.append(text)
  b.onclick = click
  ;(typeof parent==='string' ? $(parent) : parent).append(b)
  return b
}
// Four seconds at 30 fps. Keep a fractional playhead for slow motion.
const requestedCat = Number(options.get('cat'))
let resident = residents[requestedCat] ? requestedCat : 0
let action = 'jump', frame = 0, previous, animation, clip, bench
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
const actions = Object.keys(catActions)
function drawClip() {
  const index = Math.floor(frame)
  $('frame').value = index
  $('frameNumber').textContent = (index+1)+' / 120'
  clip.pose(action,frame/30)
}
function advance(now) {
  frame = (frame + Math.min(0.1,(now-(previous ?? now))/1000)*30*Number($('rate').value))%120
  previous = now
  drawClip()
  renderer.render(scene,cam)
  animation = requestAnimationFrame(advance)
}
function playback(on) {
  playing = on
  $('play').textContent = on ? '暫停' : '播放'
  cancelAnimationFrame(animation)
  previous = undefined
  if (on) animation = requestAnimationFrame(advance)
}
function showCat() {
  const cat = residents[resident]
  $('resident').value = resident
  $('visit').textContent = '前往'+cat.area+'看'+cat.name+' ›'
  options.set('cat',resident)
  coast.href = $('visit').href = coastURL()
  pressed('actions',actions.indexOf(action))
  clip = get('cat',resident)
  active = clip.model
  scene.add(active)
  const jumping = action==='jump', chasing = action==='pounce'
  if (!bench) {
    bench = get('bench').model.clone()
    bench.position.x += 0.39
    bench.position.z -= 0.03
    scene.add(bench)
  }
  bench.visible = jumping
  stand.scale.setScalar(jumping ? 1.72 : chasing ? 1.06 : 0.56)
  stand.position.y = -0.012*stand.scale.x
  target = jumping ? 0.66 : chasing ? 0.34 : clip.size.y*0.48
  scale = jumping ? 1.54 : chasing ? 1.12 : clip.size.z*0.86
  lightStage()
  $('height').textContent = clip.size.y.toFixed(2)+' m'
  $('tris').textContent = clip.triangles.toLocaleString('en-US')
  drawClip()
  active.traverse(o=>{
    if (o.isMesh && !o.material.transparent) {
      o.castShadow = true
      o.material.wireframe = wire
    }
  })
  bench.traverse(o=>{if(o.isMesh) o.material.wireframe=wire})
  render()
}
function switchCat(index) {
  resident = (index+residents.length)%residents.length
  showCat()
  history.replaceState(null,'','?'+options+'#cat')
}
residents.forEach(({name,en},i)=>$('resident').add(new Option(name+'  '+en,i)))
$('resident').onchange = e=>switchCat(Number(e.target.value))
$('previousCat').onclick = ()=>switchCat(resident-1)
$('nextCat').onclick = ()=>switchCat(resident+1)
actions.forEach(key=>{
  const b = button('actions',catActions[key][0],()=>{
    action = key
    frame = 0
    showCat()
  })
  b.dataset.action = key
})
$('play').onclick = ()=>playback(!playing)
$('restart').onclick = ()=>{frame=0; drawClip(); render(); playback(true)}
$('frame').oninput = e=>{
  playback(false)
  frame = Number(e.target.value)
  drawClip()
  render()
}
function choose() {
  cancelAnimationFrame(animation)
  request++
  motion = 0
  status('')
  if (bench) bench.visible = false
  asset = selected()
  const variant = Number(location.hash.split('/')[1])
  form = Number.isInteger(variant) && asset.forms?.[variant] ? variant : 0
  reset()
  if (active) scene.remove(active)
  stand.visible = renderer.shadowMap.enabled = false
  renderer.setSize(150,150,false)
  $('name').textContent = asset.name
  $('en').textContent = asset.en
  $('origin').hidden = !asset.shared
  $('motions').hidden = true
  $('note').textContent = asset.note ?? ''
  $('license').textContent = asset.license ?? ''
  $('levels').hidden = !supportsLOD(asset)
  $('surface').hidden = !atlas || asset.shared || asset.tree || asset.id==='flowers'
  const isCat = asset.id==='cat'
  if (!isCat) {
    options.delete('cat')
    coast.href = coastURL()
  }
  $('catControls').hidden = !isCat
  $('variants').hidden = isCat
  if (isCat) {
    $('surface').hidden = true
    playback(playing)
  }
  $('forms').replaceChildren()
  if (!isCat) asset.forms.forEach((label,i)=>button('forms',label,()=>{
    form=i
    history.replaceState(null,'','#'+asset.id+(i?'/'+i:''))
    show()
  },asset.shared ? undefined : thumbnail(asset.id,i)))
  $('parts').replaceChildren()
  $('assembly').hidden = !components[asset.id]
  for (const id of components[asset.id] ?? []) {
    const part = catalogue.find(entry=>entry.id===id)
    button('parts',part.name,()=>{
      $('search').value = ''
      $('search').oninput()
      location.hash = id
    },thumbnail(id,0))
  }
  for (const [item,b] of entries) b.setAttribute('aria-pressed',item===asset)
  const selectedButton = entries.get(asset)
  if (selectedButton.hidden) {
    if(!fromSource(asset)) source('all').checked=true
    if(!supportsLOD(asset)) $('lod-only').checked=false
    $('search').value = ''
    $('search').oninput()
  }
  const chosenFold = selectedButton.closest('details')
  chosenFold.open = true
  for (const [key,{fold}] of groups) if (fold===chosenFold) unfolded.add(key)
  labelFolds()
  selectedButton.scrollIntoView({block:'nearest',inline:'nearest'})
  document.querySelector('aside').scrollTop = 0
  stand.visible = renderer.shadowMap.enabled = true
  show()
}
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
stand.visible = false
renderer.setSize(150,150,false)
// Some shared previews show a small figure on flat grey. Crop those to the figure.
function closeUp(img) {
  img.onload = null
  const {naturalWidth:w,naturalHeight:h} = img, n = 128
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d',{willReadFrequently:true})
  canvas.width = canvas.height = n
  pen.drawImage(img,0,0,n,n)
  const {data} = pen.getImageData(0,0,n,n)
  const differs = i => Math.abs(data[i]-data[0])+Math.abs(data[i+1]-data[1])+Math.abs(data[i+2]-data[2]) > 24
  if ([n-1,n*(n-1),n*n-1].some(i=>differs(i*4))) return
  let x0 = n, y0 = n, x1 = 0, y1 = 0
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (differs((y*n+x)*4)) {
    x0 = Math.min(x0,x); x1 = Math.max(x1,x+1)
    y0 = Math.min(y0,y); y1 = Math.max(y1,y+1)
  }
  if (x1<=x0) return
  const side = Math.max((x1-x0)*w,(y1-y0)*h)/n*1.1
  canvas.width = canvas.height = 300
  pen.fillStyle = `rgb(${data[0]},${data[1]},${data[2]})`
  pen.fillRect(0,0,300,300)
  pen.drawImage(img,(x0+x1)*w/n/2-side/2,(y0+y1)*h/n/2-side/2,side,side,0,0,300,300)
  img.src = canvas.toDataURL('image/webp',.9)
}
// The full page shows every category at once. Choosing a model returns to the viewer.
function browse(on) {
  const page = document.querySelector('main')
  if (page.classList.contains('browse')===on) return
  page.classList.toggle('browse',on)
  $('browse').setAttribute('aria-pressed',on)
  $('browse').textContent = on ? '返回檢視' : '全頁瀏覽'
  $('search').oninput()
  if (!on) render()
  entries.get(asset).scrollIntoView({block:'nearest'})
}
$('browse').onclick = ()=>browse($('browse').getAttribute('aria-pressed')!=='true')
document.addEventListener('keydown',e=>{if (e.key==='Escape') browse(false)})
// Two levels: the origin, then folding categories. Entries keep their own button.
const groups = new Map(), entries = new Map(), headings = []
for (const item of catalogue) {
  const key = (item.shared ? 'shared/' : 'floor/')+item.category
  if (!groups.has(key)) {
    if (headings.length < (item.shared ? 2 : 1)) {
      const heading = document.createElement('h2')
      heading.textContent = item.shared ? '公共素材' : '本層'
      $('catalogue').append(heading)
      headings.push(heading)
    }
    const fold = document.createElement('details'), title = document.createElement('summary')
    const count = document.createElement('span'), items = document.createElement('div')
    title.append(item.category,count)
    fold.append(title,items)
    $('catalogue').append(fold)
    groups.set(key,{fold,count,items,list:[]})
    // Remember folds the visitor opens. A search opens every match for a while.
    title.onclick = ()=>{if(!filtering()) unfolded[fold.open ? 'delete' : 'add'](key);setTimeout(labelFolds)}
  }
  const group = groups.get(key)
  const b = button(group.items,item.name,()=>{
    browse(false)
    location.hash = item.id
  },item.preview ?? thumbnail(item.id,0))
  b.dataset.id = item.id
  b.title = item.name
  if (item.shared) b.firstChild.onload = e=>closeUp(e.target)
  entries.set(item,b)
  group.list.push(item)
}
const unfolded = new Set()
const filtering = () => $('browse').getAttribute('aria-pressed')==='true' || $('lod-only').checked || !!$('search').value.trim()
const visibleGroups = () => [...groups].filter(([,{fold}])=>!fold.hidden)
function labelFolds() {
  $('folds').textContent = visibleGroups().every(([,{fold}])=>fold.open) ? '全部收合' : '全部展開'
}
$('folds').onclick = ()=>{
  const open = $('folds').textContent==='全部展開'
  for (const [key,{fold}] of visibleGroups()) {
    fold.open = open
    if (!filtering()) unfolded[open ? 'add' : 'delete'](key)
  }
  labelFolds()
}
;['自動','0','1','2','3'].forEach((name,i)=>button('lod',name,()=>{manual=i-1;show()}))
// Filter by origin: this floor's own assets or the models shared by all floors.
const source = value => document.querySelector(`[name=source][value=${value}]`)
const fromSource = item => source('all').checked || source('shared').checked===!!item.shared
source('shared').disabled = !shared.length
document.querySelectorAll('[name=source]').forEach(input=>{input.onchange=()=>{
  if (source('shared').checked) $('lod-only').checked = false
  $('search').oninput()
  const first = $('catalogue').querySelector('button:not([hidden])')
  if (first && !fromSource(asset)) {
    history.replaceState(null,'','#'+first.dataset.id)
    choose()
  }
}})
$('search').oninput = () => {
  const query = $('search').value.trim().toLowerCase()
  $('search').placeholder = '搜尋 ' + catalogue.filter(fromSource).length + ' 項素材'
  $('lod-only').parentElement.hidden = source('shared').checked
  headings.forEach(h=>h.hidden=!source('all').checked)
  let total = 0
  for (const [key,{fold,count,list}] of groups) {
    let matches = 0
    for (const item of list) {
      const {name,en,category,id,note} = item
      const names = id==='cat' ? residents.map(c=>c.name+' '+c.en+' '+c.area).join(' ') : ''
      const match = fromSource(item) && (!$('lod-only').checked || supportsLOD(item)) &&
        [name,en,category,id,note,names].join(' ').toLowerCase().includes(query)
      entries.get(item).hidden = !match
      matches += match
    }
    count.textContent = matches
    fold.hidden = !matches
    fold.open = filtering() || unfolded.has(key)
    total += matches
  }
  // Drop an origin's heading when nothing below it matches.
  headings.forEach((h,i)=>{
    if (![...groups].some(([key,{fold}])=>!fold.hidden && key.startsWith(i ? 'shared/' : 'floor/'))) h.hidden = true
  })
  $('empty').hidden = !!total
  $('folds').hidden = !total
  labelFolds()
}
$('lod-only').onchange = ()=>{
  $('search').oninput()
  const first=$('catalogue').querySelector('button:not([hidden])')
  if(first && $('lod-only').checked && !supportsLOD(asset)) {
    // Switch at once. A late hashchange would clear a search typed meanwhile.
    history.replaceState(null,'','#'+first.dataset.id)
    choose()
  }
}
$('surface').onclick = () => {
  surfaces.enabled.value = 1-surfaces.enabled.value
  $('surface').setAttribute('aria-pressed',!!surfaces.enabled.value)
  render()
}
$('distance').oninput = show
$('wire').onclick = () => {
  wire = !wire
  $('wire').setAttribute('aria-pressed',wire)
  if (!asset.shared) return show()
  paintWire()
  render()
}
$('retry').onclick = show
$('reset').onclick = ()=>{reset();render()}
function magnify(factor) {
  zoom = T.MathUtils.clamp(zoom*factor,0.55,3)
  render()
}
$('minus').onclick = ()=>magnify(0.85)
$('plus').onclick = ()=>magnify(1.17)
stage.onwheel = e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*0.001))}
stage.onpointerdown = e=>{
  stage.setPointerCapture(e.pointerId)
  drag = {x:e.clientX,y:e.clientY,yaw,pitch}
}
stage.onlostpointercapture = ()=>{drag=null}
stage.onpointermove = e=>{
  if (!drag) return
  yaw = drag.yaw-(e.clientX-drag.x)*0.012
  pitch = T.MathUtils.clamp(drag.pitch+(e.clientY-drag.y)*0.01,0.04,1.47)
  render()
}
stage.onkeydown = e=>{
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key)) return
  e.preventDefault()
  if(e.key==='ArrowLeft') yaw-=0.2
  else if(e.key==='ArrowRight') yaw+=0.2
  else if(e.key==='ArrowUp') pitch=Math.min(1.47,pitch+0.15)
  else if(e.key==='ArrowDown') pitch=Math.max(0.04,pitch-0.15)
  else return magnify(e.key==='-' ? 0.85 : 1.17)
  render()
}
$('search').oninput()
choose()
window.addEventListener('hashchange',choose)
new ResizeObserver(render).observe(stage)
