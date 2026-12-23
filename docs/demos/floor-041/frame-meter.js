// Count shared buffers once, including reserved instance capacity. This is
// scene attribute storage, not driver VRAM or a texture residency estimate.
function geometryMiB(scene){
  const buffers=new Set(), geometries=new Set()
  function attribute(a){
    if(a) buffers.add(a.array ?? a.data.array)
  }
  scene.traverse(o=>{
    attribute(o.instanceMatrix)
    attribute(o.instanceColor)
    const g=o.geometry
    if(!g || geometries.has(g)) return
    geometries.add(g)
    attribute(g.index)
    for(const a of Object.values(g.attributes)) attribute(a)
  })
  let bytes=0
  for(const a of buffers) bytes+=a.byteLength
  return (bytes/1048576).toFixed(1)
}

export function frameMeter(renderer,en,initial,debug,cascades){
  const button=document.querySelector('#perf-open'), panel=document.querySelector('#perf-stats')
  const gl=renderer.getContext(), info=renderer.info
  const label=(zh,english)=>en?english:zh
  const frames=[], pending=[]
  let active=false, ext, query, gpu, start, previous, report, memoryAt, memory
  let shadowUpdates=0, shadowFrames=0
  const sumUpdates=()=>cascades.updates.reduce((a,b)=>a+b,0)
  button.title=label('效能統計 (P)','Performance (P)')
  function toggle(on=!active){
    active=on
    info.autoReset=!(active || debug)
    button.setAttribute('aria-expanded',String(on))
    panel.hidden=!on
    panel.textContent=label('正在量測…','Sampling…')
    button.textContent='FPS'
    frames.length=0
    for(const q of pending) gl.deleteQuery(q)
    pending.length=0
    previous=gpu=undefined
    memoryAt=-Infinity
    report=performance.now()
    shadowUpdates=sumUpdates()
    shadowFrames=0
    if(on) ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }
  button.onclick=()=>toggle()
  toggle(initial)
  document.addEventListener('visibilitychange',()=>{
    previous=undefined
    frames.length=0
  })
  function begin(){
    if(active || debug) info.reset()
    if(!active) return
    start=performance.now()
    if(!ext) return
    // Never wait for a GPU fence. Discard invalid timings after a clock reset.
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
      for(const q of pending) gl.deleteQuery(q)
      pending.length=0
      gpu=undefined
    }
    while(pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
      const q=pending.shift()
      gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
      gl.deleteQuery(q)
    }
    if(pending.length<6 && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
      query=gl.createQuery()
      if(query) gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    }
  }
  function end(scene,reflection=0){
    if(!active) return
    if(query){
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(query)
      query=null
    }
    const now=performance.now()
    const updates=sumUpdates()
    if(updates!==shadowUpdates) shadowFrames++
    shadowUpdates=updates
    if(previous!==undefined && start>previous) frames.push({dt:start-previous,cpu:now-start,
      tris:info.render.triangles,calls:info.render.calls,reflection,gpu})
    previous=start
    if(!frames.length || now-report<650) return
    if(now-memoryAt>3500){
      memory=geometryMiB(scene)
      memoryAt=now
    }
    const avg=k=>frames.reduce((s,f)=>s+f[k],0)/frames.length
    const num=k=>Math.round(avg(k)).toLocaleString('en-US')
    const timings=frames.map(f=>f.dt).sort((a,b)=>a-b)
    const gpuTimes=frames.filter(f=>f.gpu!==undefined)
    const gpuMs=gpuTimes.length ? (gpuTimes.reduce((s,f)=>s+f.gpu,0)/gpuTimes.length).toFixed(1)+' ms'
      : ext?'…':label('不支援','N/A')
    button.textContent=(1000/avg('dt')).toFixed(1)+' FPS'
    const rows=[
      [label('平均幀時間','Frame time'),avg('dt').toFixed(1)+' ms'],
      [label('慢幀 P95','Frame P95'),timings[Math.ceil(timings.length*.95)-1].toFixed(1)+' ms'],
      [label('CPU 提交','CPU submit'),avg('cpu').toFixed(1)+' ms'],
      [label('GPU 耗時','GPU time'),gpuMs],
      [label('三角形／幀','Triangles/frame'),num('tris')],
      [label('繪製次數／幀','Draws/frame'),num('calls')],
      [label('反射階段三角形','Reflection phase'),num('reflection')],
      [label('更新陰影的幀數','Shadow frames'),shadowFrames+' / '+frames.length],
      [label('幾何緩衝估算','Geometry est.'),memory+' MiB'],
      [label('幾何體／貼圖','Geometries/textures'),info.memory.geometries+' / '+info.memory.textures],
      [label('渲染解析度','Resolution'),gl.drawingBufferWidth+' × '+gl.drawingBufferHeight],
    ]
    panel.replaceChildren(...rows.map(([k,v])=>{
      const row=document.createElement('div'), value=document.createElement('b')
      value.textContent=v
      row.append(k,value)
      return row
    }))
    const note=document.createElement('small')
    note.textContent=label('含陰影與反射等重複繪製。幾何估算不含貼圖，無法讀取總顯存。','Includes repeated passes. Geometry excludes textures. Total VRAM unavailable.')
    panel.append(note)
    shadowFrames=0
    frames.length=0
    report=now
  }
  return {begin,end,toggle}
}
