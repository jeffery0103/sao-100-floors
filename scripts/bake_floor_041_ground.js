// Signed distances from the plan, so paving and banks keep smooth edges at any
// zoom. Red holds the roads, green the inland water, blue the house courts.
// 128 marks the edge, 24 steps are one metre and lower values lie inside.
const size = 3840, scale = size/480, out = 960

function layer(paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  ctx.setTransform(scale,0,0,scale,240*scale,220*scale)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = ctx.strokeStyle = 'black'
  paint(ctx)
  const data = ctx.getImageData(0,0,size,size).data
  return Uint8Array.from({length:size*size},(_,i)=>data[4*i+3]>127 ? 1 : 0)
}

// Exact squared distance to the nearest set cell, one axis at a time.
function distances(mask, target) {
  const far = 1e9, d = new Float32Array(size*size)
  for (let i=0;i<d.length;i++) d[i] = mask[i]===target ? 0 : far
  const f = new Float32Array(size), v = new Int32Array(size), z = new Float64Array(size+1)
  function line(first, step) {
    for (let q=0;q<size;q++) f[q] = d[first+q*step]
    let k = 0
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity
    for (let q=1;q<size;q++) {
      let s
      do s = (f[q]+q*q-f[v[k]]-v[k]*v[k])/(2*q-2*v[k]); while (s<=z[k] && k-->0)
      v[++k] = q; z[k] = s; z[k+1] = Infinity
    }
    k = 0
    for (let q=0;q<size;q++) {
      while (z[k+1]<q) k++
      d[first+q*step] = (q-v[k])**2+f[v[k]]
    }
  }
  for (let x=0;x<size;x++) line(x,size)
  for (let y=0;y<size;y++) line(y*size,1)
  return d
}

// Closing fills the thin wedges between two roads and rounds their corners.
function signed(mask, close, erase) {
  if (close) {
    const grown = distances(mask,1).map(d=>d<=(close*scale)**2 ? 1 : 0)
    const shrunk = distances(grown,0)
    mask = Uint8Array.from(shrunk,d=>d>(close*scale)**2 ? 1 : 0)
  }
  if (erase) {
    const gap = layer(erase)
    mask = mask.map((v,i)=>gap[i] ? 0 : v)
  }
  const outside = distances(mask,1), inside = distances(mask,0)
  const small = new Uint8Array(out*out), step = size/out
  // Average about a metre, which removes the staircase of the source mask.
  const field = outside.map((d,i)=>Math.sqrt(d)-Math.sqrt(inside[i])), pass = new Float32Array(size*size), reach = 4
  for (const [from,to,along,line] of [[field,pass,1,size],[pass,field,size,1]])
    for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
      let sum = 0
      for (let k=-reach;k<=reach;k++) sum += from[j*line+along*Math.max(0,Math.min(size-1,i+k))]
      to[j*line+i*along] = sum/(2*reach+1)
    }
  for (let y=0;y<out;y++) for (let x=0;x<out;x++) {
    const k = (y*step+step/2)*size+x*step+step/2
    small[y*out+x] = Math.max(0,Math.min(255,Math.round(128+24*field[k]/scale)))
  }
  return small
}

export function groundLines({ground,streetStart,bridges}, courts) {
  const roads = signed(layer(ctx=>{
    for (const [d,,stroke,width] of ground.slice(streetStart)) {
      const footpath = stroke==='#bda788'
      if (typeof d!=='string' || !footpath && !['#fffefa','#ffe4a4','#fff6e3'].includes(stroke)) continue
      ctx.lineWidth = footpath ? 1.9 : width
      ctx.stroke(new Path2D(d))
    }
    for (const [x,z,r] of [[162,33,14.6],[167,124,10.9],[-10,193,8.4],[-4,-179,9.2],[204,49,9.7],[-155,-157,7]]) {
      ctx.beginPath(); ctx.arc(x,z,r,0,Math.PI*2); ctx.fill()
    }
    for (const box of [[-3.2,-65,6.4,17],[-89,-15.8,27,1.95],[72.5,28.15,16.5,3.55]]) ctx.fillRect(...box)
  }),1.7,ctx=>{
    // Mainland bridges carry their own deck, so no paving shows underneath.
    ctx.lineWidth = 7
    ctx.lineCap = 'butt'
    for (const [x,z,u,v] of bridges) {
      if (z>37) continue
      const t = 1/Math.hypot(u-x,v-z)
      ctx.beginPath(); ctx.moveTo(x+t*(u-x),z+t*(v-z)); ctx.lineTo(u-t*(u-x),v-t*(v-z)); ctx.stroke()
    }
  })
  const water = signed(layer(ctx=>{
    for (const [d,fill,stroke,width] of ground) {
      const lake = stroke==='#8fc8d1'
      if (typeof d!=='string' || !lake && !['#8acbda','#7bc5d7'].includes(stroke)) continue
      ctx.lineWidth = width
      if (lake) ctx.fill(new Path2D(d))
      ctx.stroke(new Path2D(d))
    }
  }),0)
  const yards = courts ? signed(layer(ctx=>ctx.drawImage(courts,-240,-220,480,480)),1) : new Uint8Array(out*out).fill(255)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = out
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(out,out)
  for (let i=0;i<out*out;i++) image.data.set([roads[i],water[i],yards[i],255],4*i)
  ctx.putImageData(image,0,0)
  return canvas.toDataURL().split(',')[1]
}
