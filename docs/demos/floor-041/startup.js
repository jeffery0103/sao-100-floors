// All milestones are relative to navigation. Stage durations include browser
// waits only where explicitly labelled. Resource transfers can overlap CPU.
import {debug, englishUI, directLink, startup} from './options.js'
const classic = startup === 'classic'
export const progressive = !classic && startup !== 'prebuilt' && !directLink
const report = window.f041Loading = {progressive, prebuilt:false, stages:[]}

// Each entry is a stage, its usual share of the wait in ms, and the label to
// show while it runs. stage() is called when a step ends, so it shows the next.
const arrival = [
  ['navigation and modules', 300, '下載場景檔案', 'Downloading the scene'],
  ['renderer and textures', 180, '準備材質', 'Preparing materials'],
  ['plaza', 150, '鋪設中央廣場', 'Paving the plaza'],
  ['coast', 670, '建造海岸與小鎮', 'Building the coast and town'],
  ['near districts', 650, '建造港灣兩岸', 'Building the harbour'],
  ['foliage', 40, '種植花草樹木', 'Planting trees'],
  ['instances', 120, '整理模型', 'Arranging models'],
  ['lighting and controls', 240, '設定燈光', 'Setting the lights'],
  ['shader programs', 1500, '編譯材質', 'Compiling materials'],
  ['animation and trees', 95, '計算光影與倒影', 'Rendering light and reflections'],
  ['reflections and shadows', 560, '計算光影與倒影', 'Rendering light and reflections'],
  ['main render submission', 440, '計算光影與倒影', 'Rendering light and reflections'],
]
const outskirts = [
  ['district data', 60, '讀取地圖', 'Reading the map'],
  ['ground raster', 470, '繪製道路與地面', 'Drawing roads and ground'],
  ['landmarks', 580, '建造地標與橋樑', 'Building landmarks and bridges'],
  ['terrain mesh', 130, '塑造山坡', 'Shaping the hills'],
  ['cliffs', 60, '雕琢懸崖', 'Carving the cliffs'],
  ['street buildings', 440, '建造山城與漁村', 'Building the hill town and villages'],
  ['landscape', 260, '布置庭院與岸石', 'Dressing yards and shores'],
  ['outer foliage', 25, '種植外圍樹林', 'Planting the outer woods'],
  ['outer programs', 400, '編譯材質', 'Compiling materials'],
  ['outer instances', 95, '整理模型', 'Arranging models'],
  ['complete', 640, '更新全城光影', 'Updating the city light'],
]
let steps = progressive ? arrival : [...arrival.slice(0,5), ...outskirts.slice(0,7), ...arrival.slice(5)]
let next = 0, box = document.querySelector('#err')
function show() {
  if (!box || !steps[next]) return
  const total = steps.reduce((sum,[,ms])=>sum+ms,0)
  const done = steps.slice(0,next).reduce((sum,[,ms])=>sum+ms,0)/total
  const label = steps[next][englishUI ? 3 : 2]
  box.querySelector('.stage').textContent = label + '… ' + Math.round(done*100) + '%'
  const bar = box.querySelector('[role=progressbar]')
  bar.setAttribute('aria-valuenow',Math.round(done*100))
  // Let the fill creep through the current stage. Transforms keep moving on
  // the compositor while geometry work occupies the main thread.
  const fill = bar.firstElementChild
  fill.style.transitionDuration = steps[next][1]*1.6 + 'ms'
  fill.style.transform = `scaleX(${done+.9*steps[next][1]/total})`
}
function advance(name) {
  const index = steps.findIndex(([step],i)=>i>=next && step===name)
  if (index < 0) return
  next = index+1
  show()
}
// The town is playable now. Move the remaining work to a slim bar.
function showOutskirts() {
  box = document.createElement('div')
  box.id = 'assembly'
  box.innerHTML = '<div class="stage"></div><div role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>'
  document.body.append(box)
  steps = outskirts
  next = 0
  show()
}
function failed() {
  if (report.complete || !box?.isConnected) return
  box.textContent = englishUI ? 'Loading failed. Please reload the page.' : '載入失敗，請重新整理頁面。'
}
// A module that fails to download only reports to its script tag, so capture it.
window.addEventListener('error',event=>{if(event.error || event.target.tagName==='SCRIPT')failed()},true)
window.addEventListener('unhandledrejection',failed)
if (englishUI && box) box.querySelector('strong').textContent = 'Loading the coast'
show()
// Give the label a frame on screen. Hidden tabs have no frames, so use a timer too.
export const paint = () => new Promise(resolve=>{
  requestAnimationFrame(()=>setTimeout(resolve,0))
  setTimeout(resolve,80)
})

let last = 0
export function stage(name) {
  advance(name)
  const end = performance.mark('041:' + name).startTime
  report.stages.push({name, ms:Math.round(end-last), elapsed:Math.round(end)})
  last = end
}
export async function pause() {
  if (!progressive) return paint()
  await new Promise(resolve=>setTimeout(resolve,0))
  stage('browser wait')
}
export function milestone(name) {
  stage(name)
  report[name] = Math.round(last)
  if (name === 'playable' && progressive) showOutskirts()
  if (name === 'complete') document.querySelector('#assembly')?.remove()
  if (debug) {
    const panel = document.querySelector('#startupTiming') || document.createElement('button')
    panel.id = 'startupTiming'
    panel.style.cssText = 'position:fixed;right:12px;top:20%;z-index:1000;padding:8px;background:#102738de;color:white;border:0;white-space:pre;text-align:left;font:12px/1.5 monospace'
    const en = englishUI
    panel.textContent = (en ? 'Playable ' : '可操作 ') + report.playable + ' ms'
    if (report.complete) {
      panel.textContent += (en ? '   Full scene ' : '   全圖 ') + report.complete + ' ms'
      for (const item of report.stages.slice().sort((a,b)=>b.ms-a.ms).slice(0,5))
        panel.textContent += '\n' + item.name.padEnd(25) + String(item.ms).padStart(5) + ' ms'
    }
    panel.onclick = ()=>panel.remove()
    document.body.append(panel)
  }
  if (name !== 'complete') return
  report.resources = performance.getEntriesByType('resource').map(r=>({
    file:r.name.split('/').pop(), ms:Math.round(r.duration), bytes:r.transferSize,
    start:Math.round(r.startTime), end:Math.round(r.responseEnd)
  }))
  if (debug) {
    console.table(report.stages)
    console.table(report.resources)
  }
}

// Gzip of quantized columns and a JSON plan; pack_layout() is the encoder.
// Each value is a zigzag delta, split into three byte planes.
function columns(bytes) {
  const n = bytes.length/3
  let i = 0
  return (out,offset,step,count,scale)=>{
    let value = 0
    for (const end=i+count; i<end; i++, offset+=step) {
      const delta = bytes[i] | bytes[i+n]<<8 | bytes[i+2*n]<<16
      value += delta>>>1 ^ -(delta&1)
      out[offset] = value/scale
    }
  }
}
// A missing artifact or unsupported decoder keeps the procedural path usable.
async function loadLayout() {
  if (classic || !globalThis.DecompressionStream) return null
  try {
    const response = await fetch(new URL('./layout-v2.bin.gz',import.meta.url))
    if (!response.ok) throw Error(response.status)
    const startDecode = performance.now()
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
    const data = await new Response(stream).arrayBuffer()
    const end = data.byteLength-4
    const start = end-new DataView(data).getUint32(end,true)
    const plan = JSON.parse(new TextDecoder().decode(new Uint8Array(data,start,end-start)))
    if (!plan.blocks.length || plan.blocks.some(count=>!Number.isInteger(count) || count<=0 || count%4)) throw Error('Invalid facade')
    if (start !== 3*(2*481*481+11*plan.blocks.reduce((a,b)=>a+b))) throw Error('Invalid buffer size')
    const read = columns(new Uint8Array(data,0,start)), heights = new Float32Array(481*481), roadbed = heights.slice()
    for (const grid of [heights,roadbed]) read(grid,0,1,grid.length,1024)
    // Position, colour, UV and normal follow each other inside a block.
    plan.blocks = plan.blocks.map(count=>{
      const block = new Float32Array(count*11)
      let first = 0
      for (const [width,scale] of [[3,1024],[3,65536],[2,65536],[3,127]]) {
        for (let axis=0; axis<width; axis++) read(block,first+axis,width,count,scale)
        first += width*count
      }
      return block
    })
    if (!plan.parcels?.length || !Number.isInteger(plan.seed)) throw Error('Invalid layout')
    report.decodeElapsed = Math.round(performance.now()-startDecode)
    report.prebuilt = true
    return {...plan,heights,roadbed}
  } catch (error) {
    console.warn('Using procedural districts',error)
    return null
  }
}

// This small module runs before the scene modules finish loading.
export const prebuilt = loadLayout()
export const districtData = progressive ? fetch(new URL('./blockout.json',import.meta.url))
  .then(response=>response.json()).catch(()=>null) : null
