import * as T from '../../three.module.min.js'
import {enabled} from './workshop.js'

// Bake a second, non-overlapping UV set at assembly time. Neither the
// facade's window lookup nor the landmark's masonry coordinates are moved.
let pixels, loading
export function loadLimewash(){
  return loading ??= new T.ImageLoader().loadAsync(new URL('./limewash.webp',import.meta.url).href)
    .then(image=>{
      const c=document.createElement('canvas')
      c.width=c.height=1024
      const ctx=c.getContext('2d')
      ctx.drawImage(image,0,0,1024,1024)
      pixels=ctx.getImageData(0,0,1024,1024).data
    }).catch(()=>null)
}

const frac=x=>x-Math.floor(x)
const hash=n=>frac(Math.sin(n*13.172+17.35)*43758.54)
const clamp=x=>Math.max(0,Math.min(1,x))
const faces=[0,1,2,3,4,5]

// Pack long walls at higher density than small trim. Reject faces too
// small to survive the two-texel gutters instead of aliasing another island.
function pack(charts,size){
  const total=charts.reduce((sum,c)=>sum+c.w*c.h,0)
  let density=Math.min(91,size*Math.sqrt(.56/total))
  for(let pass=0;pass<6;pass++){
    let x=0,y=0,row=0
    for(const c of charts){
      c.dx=Math.min(size-4,Math.max(3,Math.ceil(c.w*density)))
      c.dy=Math.min(size-4,Math.max(3,Math.ceil(c.h*density)))
    }
    charts.sort((a,b)=>b.dy-a.dy)
    for(const c of charts){
      if(x+c.dx+4>size){y+=row;x=row=0}
      c.x=x+2;c.y=y+2
      x+=c.dx+4
      row=Math.max(row,c.dy+4)
    }
    if(y+row<=size) break
    density*=.76
  }
}

// R is mineral colour variation, G is contact darkening and B is wear.
// Source orientation is always vertical on walls. A broad face retains
// both the runoff under the cap and damp discolouration at its foot.
function paint(data,size,c){
  const {x,y,dx,dy,seed}=c
  const w=.36+.61*hash(seed+1), h=.51+.48*hash(seed+2)
  const u0=hash(seed+3)*(1-w), v0=hash(seed+4)*(1-h)
  const base=hash(seed)-.5
  for(let j=-2;j<dy+2;j++){
    const t=clamp(j/(dy-1))
    const sy=Math.floor((v0+h*t)*1023)
    const foot=clamp(1-(1-t)*c.h/.32), cap=clamp(1-t*c.h/.13)
    for(let i=-2;i<dx+2;i++){
      const s=clamp(i/(dx-1))
      const sx=Math.floor((u0+w*s)*1023), k=(sx+sy*1024)*4
      const mineral=(pixels[k+1]-202)/82
      const stain=(pixels[k]-pixels[k+2])/110
      const edge=clamp(1-Math.min(Math.min(s,1-s)*c.w,Math.min(t,1-t)*c.h)/.04)
      const o=4*((y+j)*size+x+i)
      data[o]=Math.min(255,Math.max(0,128+mineral*91+base*37))
      data[o+1]=255*clamp((foot*.7+cap*.46)*(.54-.4*mineral+.35*stain))
      data[o+2]=255*clamp(edge*(.52+mineral*.52)+stain*.18)
      data[o+3]=255
    }
  }
}

// Bake contact shade directly below each opening and pair the two
// rain trails with its sill ends, including on rotated hill streets.
function bakeSills(data,size,c){
  for(const [x,y,width] of c.sills){
    const l=x/c.w*c.dx, r=(x+width)/c.w*c.dx, top=(1-y/c.h)*c.dy
    const tx=c.dx/c.w,ty=c.dy/c.h
    for(let j=Math.max(0,Math.floor(top));j<Math.min(c.dy,top+1.3*ty);j++){
      const drop=(j-top)/ty
      for(let i=Math.max(0,Math.floor(l-.23*tx));i<Math.min(c.dx,r+.23*tx);i++){
        const k=4*((c.y+j)*size+c.x+i)
        const d=Math.min(Math.abs(i-l),Math.abs(i-r))/tx
        const trail=clamp(1-d/.16)*clamp(1-drop/1.3)
        const lip=clamp(1-drop/.28)*clamp(1-Math.max(0,l-i,i-r)/(.23*tx))
        data[k+1]=Math.min(255,data[k+1]+(145*trail+172*lip)*(1.3-data[k]/255))
      }
    }
  }
}

// Cache the source atlas once. Source UVs still drive the night windows.
const sources=new WeakMap()
function sourcePixels(image){
  if(!sources.has(image)){
    const {width:w,height:h}=image
    const canvas=document.createElement('canvas')
    canvas.width=w; canvas.height=h
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    sources.set(image,{w,h,data:ctx.getImageData(0,0,w,h).data})
  }
  return sources.get(image)
}

// Convert the temporary masks to sRGB albedo. Alpha holds linear surface
// relief. Never bake direct light, so the same page works at dusk.
function albedo(data,size,c){
  const {entry:{o,kind},start,x,y,dx,dy,seed}=c
  const {color,uv}=o.geometry.attributes
  const tint=o.material.color.clone()
  if(color && o.material.vertexColors) tint.multiply(new T.Color().fromBufferAttribute(color,start))
  if(c.instance!==undefined && o.instanceColor){
    const instance=new T.Color()
    o.getColorAt(c.instance,instance)
    tint.multiply(instance)
  }
  tint.convertLinearToSRGB()
  // Loft grids may change glaze or stone colour at each cell.
  const grid=c.cols && color && Array.from({length:c.cols*c.rows},(_,i)=>
    new T.Color().fromBufferAttribute(color,start+4*i).convertLinearToSRGB())
  const image=o.material.map?.image
  const source=image?.width && uv && (kind==='wall'||kind==='rail') && sourcePixels(image)
  const u=source && uv.getX(start), v=source && uv.getY(start)
  const du=source && uv.getX(start+1)-u, dv=source && uv.getY(start+3)-v
  const tile=kind==='wall' && Math.floor(u*4)+4*Math.floor((1-v)*4)
  const roof=kind==='roof' || tile===3
  const wood=tint.r>tint.b*1.38 && tint.r<.78 && !roof
  const phase=hash(seed+11)*15
  for(let j=-2;j<dy+2;j++){
    const t=clamp(j/(dy-1))
    for(let i=-2;i<dx+2;i++){
      const s=clamp(i/(dx-1)), k=4*((y+j)*size+x+i)
      const relief=data[k]/255-.5, salt=data[k+1]/255, rim=data[k+2]/255
      const pigment=grid?grid[Math.min(c.rows-1,Math.floor((1-t)*c.rows))*c.cols+
        Math.min(c.cols-1,Math.floor(s*c.cols))]:tint
      let r=255,g=255,b=255
      if(source){
        const ix=Math.floor(clamp(u+s*du)*(source.w-1))
        const iy=Math.floor(clamp(1-v-(1-t)*dv)*(source.h-1))
        const a=(ix+iy*source.w)*4
        r=source.data[a]; g=source.data[a+1]; b=source.data[a+2]
      }
      let tone=.94+relief*.88+rim*.095
      if(roof){
        const row=t*(kind==='roof'?18:Math.ceil(c.h/.39))
        const col=s*(kind==='roof'?65:Math.ceil(c.w/.28))
        tone*=.81+.33*hash(seed+Math.floor(col)+91*Math.floor(row))-.21*Math.pow(frac(row),5)
      }else if(wood){
        const grain=(c.w>c.h?t*c.h:s*c.w)*110+phase+relief*5
        tone*=.94+.09*Math.sin(grain)+.045*Math.sin(2.3*grain)
      }else if(c.h>1.1 && kind!=='cloth'){
        const channel=.5+.5*Math.sin(phase+s*c.w*9+relief*2)
        tone-=.23*Math.pow(t,4)*channel+.17*Math.pow(1-t,6)
      }
      data[k]=Math.min(255,r*pigment.r*Math.max(.14,tone-.49*salt))
      data[k+1]=Math.min(255,g*pigment.g*Math.max(.14,tone-.42*salt))
      data[k+2]=Math.min(255,b*pigment.b*Math.max(.14,tone-.5*salt))
      data[k+3]=255*clamp(.5+relief-.37*salt+.2*rim)
    }
  }
}

function bind(base,map,kind,sharedTint){
  const m=base.clone()
  m.defines={...base.defines}
  m.customProgramCacheKey=()=>base.customProgramCacheKey()+'/building/'+kind+'/'+sharedTint
  m.onBeforeCompile=(sh,r)=>{
    base.onBeforeCompile.call(base,sh,r)
    sh.uniforms.fabricMap={value:map}
    sh.uniforms.fabricOn=enabled
    const inst=kind==='instances'
    const lookup=inst?`
      float s=float(gl_VertexID/4);
      vec2 face=vec2(mod(s,3.),floor(s/3.));
      patinaUV=fabricRect.xy+fabricRect.zw*(face+.08+.84*vec2(uv.x,1.-uv.y))/vec2(3.,2.);
    `:'patinaUV=fabricUV;'
    sh.vertexShader=(inst?'attribute vec4 fabricRect;':'attribute vec2 fabricUV;')+
      'varying vec2 patinaUV;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n'+lookup)
    const phong=m.isMeshPhongMaterial
    const chunk=phong?'#include <lights_phong_fragment>':'#include <lights_physical_fragment>'
    sh.fragmentShader='uniform sampler2D fabricMap;uniform float fabricOn;varying vec2 patinaUV;\n'+
      sh.fragmentShader.replace(chunk,`
        {
          vec4 aged=texture2D(fabricMap,patinaUV);
          float footprint=max(length(dFdx(patinaUV)),length(dFdy(patinaUV)));
          float valid=step(.00001,patinaUV.x)*fabricOn*(1.-smoothstep(.012,.055,footprint));
          ${kind==='wall'?'if(pane) valid=0.;':''}
          ${kind==='rail'?'valid*=1.-lampLit;':''}
          float bleach=aged.a-.5;
          // Shared instanced roof and cloth pages carry neutral albedo.
          // Box pages already contain a separate colour per instance.
          ${sharedTint?'aged.rgb*=diffuseColor.rgb;':''}
          diffuseColor.rgb=mix(diffuseColor.rgb,aged.rgb,valid*.79);
          // Perturb only the lit surface, leaving emissive and window shaders intact.
          vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition);
          vec3 a=cross(py,normal), b=cross(normal,px);
          float det=dot(px,a);
          vec3 gradient=(a*dFdx(bleach)+b*dFdy(bleach))*sign(det)/max(abs(det),1e-9);
          normal=normalize(normal-valid*gradient*min(.0018,.11/max(.01,length(gradient))));
          ${phong?'':'roughnessFactor=clamp(roughnessFactor+valid*(-.31*bleach),.06,1.);'}
        }
        ${chunk}
      `)
  }
  return m
}

// One chart per independent surface. Keep indices and normals intact so
// animated pieces, facade LOD ranges and collision geometry still match.
export function bakeBuilding(objects, limit=512){
  if(!pixels) return
  const charts=[], entries=[]
  let area=0
  for(const o of objects){
    const g=o.geometry, p=g.attributes.position
    const kind=g.userData.structure
    if(!kind || !p.count || o.userData.baked) continue
    const attr=new Uint16Array(kind==='instances'?o.count*4:p.count*2)
    const entry={o,attr,kind,used:0}
    const add=(w,h,start,write)=>{
      if(kind!=='instances' && (w*h<(kind==='relief'?.012:.035) || Math.min(w,h)<.04)) return
      const seed=13*p.getX(start)+7*p.getY(start)+17*p.getZ(start)+.91*start+entries.length
      charts.push({w,h,seed,entry,write,start})
      area+=w*h
      return charts.at(-1)
    }
    if(kind==='instances'){
      const matrix=new T.Matrix4(), v=new T.Vector3()
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix)
        v.setFromMatrixScale(matrix)
        if(Math.max(v.x,v.y,v.z)<.8 || v.x*v.y+v.y*v.z+v.x*v.z<.48) continue
        const w=Math.max(v.x,v.z), h=Math.max(v.y,Math.min(v.x,v.z))
        add(w*1.5,h,0,null)
        const chart=charts.at(-1)
        chart.seed=matrix.elements[12]*23+matrix.elements[13]*17+matrix.elements[14]*11
        chart.instance=i
      }
    } else if(kind==='wall' || kind==='rail'){
      const dist=(a,b)=>Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b))
      let wall
      const uv=g.attributes.uv
      for(let i=0;i+3<p.count;i+=4){
        if(kind==='rail' && g.attributes.lit.getX(i)) continue
        const chart=add(dist(i,i+1),dist(i,i+3),i,put=>{
          put(i,0,1);put(i+1,1,1);put(i+2,1,0);put(i+3,0,0)
        })
        if(kind!=='wall' || !chart) continue
        const tile=Math.floor(uv.getX(i)*4)+4*Math.floor((1-uv.getY(i))*4)
        if(tile===0){
          wall=chart
          wall.sills=[]
          wall.corner=new T.Vector3().fromBufferAttribute(p,i)
          wall.right=new T.Vector3().fromBufferAttribute(p,i+1).sub(wall.corner).normalize()
        }else if(wall && tile>=4 && tile<8){
          const delta=new T.Vector3().fromBufferAttribute(p,i).sub(wall.corner)
          const x=delta.dot(wall.right),y=delta.y
          if(x>=0 && x+chart.w<=wall.w+.01 && y>0 && y<wall.h)
            wall.sills.push([x,y,chart.w])
        }
      }
    } else if(kind==='round'){
      const {radialSegments,heightSegments}=g.parameters
      const count=radialSegments?(radialSegments+1)*(heightSegments+1):p.count
      const span=new T.Box3().setFromBufferAttribute(p).getSize(new T.Vector3()).multiply(o.scale)
      add(Math.PI*span.x,span.y,0,put=>{
        for(let k=0;k<count;k++) put(k,clamp(g.attributes.uv.getX(k)),1-g.attributes.uv.getY(k))
      })
    } else if(kind==='relief'){
      for(const {first,w,h} of g.userData.islands) add(w,h,first,put=>{
        put(first,0,1);put(first+1,1,1);put(first+2,1,0)
        put(first+3,0,1);put(first+4,1,0);put(first+5,0,0)
      })
    } else if(kind==='sculpt'){
      for(const {first,count,w,h,axis,coords,side,cols,rows,triangle} of g.userData.islands){
        const chart=add(w,h,first,put=>{
          if(triangle){
            const [edge,u]=triangle, origin=Math.min(u,0)
            put(first,-origin/w,1);put(first+1,(edge-origin)/w,1);put(first+2,(u-origin)/w,0)
          }else if(cols){
            let k=first
            for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
              put(k++,i/cols,1-j/rows);put(k++,(i+1)/cols,1-j/rows)
              put(k++,(i+1)/cols,1-(j+1)/rows);put(k++,i/cols,1-(j+1)/rows)
            }
          }else if(coords){
            for(let j=0;j<count;j++) put(first+j,coords.getX(j),1-coords.getY(j))
          } else {
            for(let j=0;j<8;j++){
              if((j>>axis&1)!==(side&1)) continue
              const u=axis===0?j>>2&1:j&1, v=axis===1?j>>2&1:j>>1&1
              put(first+3*j+axis,u,1-v)
            }
          }
        })
        if(chart && cols) Object.assign(chart,{cols,rows})
      }
    } else if(kind==='arch'){
      g.computeBoundingBox()
      const box=g.boundingBox, span=box.getSize(new T.Vector3())
      for(const sign of [-1,1]) add(span.x,span.y,0,put=>{
        for(let j=0;j<p.count;j+=3){
          if(g.attributes.normal.getZ(j)*sign<.65) continue
          for(let k=j;k<j+3;k++) put(k,(p.getX(k)-box.min.x)/span.x,1-(p.getY(k)-box.min.y)/span.y)
        }
      })
    } else if(kind==='roof' || kind==='cloth'){
      add(kind==='roof'?14:1.1,kind==='roof'?8:2,0,put=>{
        const uv=g.attributes.uv
        for(let k=0;k<p.count;k++) put(k,uv.getX(k),1-uv.getY(k))
      })
    } else if(kind==='box'){
      if(!g.boundingBox) g.computeBoundingBox()
      const lengths=g.boundingBox.getSize(new T.Vector3()).multiply(o.scale).toArray().map(Math.abs)
      for(const side of faces){
        const axis=side>>1
        add(lengths[axis===0?2:0],lengths[axis===1?2:1],side*4,put=>{
          for(let k=4*side;k<4*side+4;k++) put(k,g.attributes.uv.getX(k),1-g.attributes.uv.getY(k))
        })
      }
    }
    entries.push(entry)
  }
  if(!charts.length) return
  const size=Math.min(limit,area<6?128:area<40?256:area<100?512:1024)
  // Preserve the most legible surfaces if a district contains thousands of small parts.
  charts.sort((a,b)=>b.w*b.h-a.w*a.h)
  charts.length=Math.min(charts.length,Math.floor(size*size/128))
  pack(charts,size)
  const data=new Uint8Array(size*size*4)
  const map=new T.DataTexture(data,size,size)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  for(const c of charts){
    if(c.y+c.dy+2>size) continue
    paint(data,size,c)
    if(c.sills?.length) bakeSills(data,size,c)
    albedo(data,size,c)
    const {attr}=c.entry
    if(c.instance!==undefined){
      attr.set([c.x+.5,c.y+.5,c.dx-1,c.dy-1].map(n=>Math.round(n*65535/size)),c.instance*4)
    }else c.write((k,u,v)=>{
      attr[2*k]=Math.round(65535*(c.x+.5+u*(c.dx-1))/size)
      attr[2*k+1]=Math.round(65535*(c.y+.5+v*(c.dy-1))/size)
    })
    c.entry.used++
  }
  const variants=new Map()
  for(const {o,attr,kind,used} of entries){
    if(!used) continue
    if(kind==='instances') o.geometry.setAttribute('fabricRect',new T.InstancedBufferAttribute(attr,4,true))
    else o.geometry.setAttribute('fabricUV',new T.BufferAttribute(attr,2,true))
    const sharedTint=!!o.instanceColor && kind!=='instances'
    const key=o.material.id+'/'+kind+'/'+sharedTint
    if(!variants.has(key)) variants.set(key,bind(o.material,map,kind,sharedTint))
    o.material=variants.get(key)
    o.userData.baked=used
  }
  return map
}

// DataTexture's first row is V=0. Flip for a conventional PNG UV sheet.
export function downloadAlbedo(model,name){
  const map=model.userData.albedo
  if(!map) return
  const {width,height,data}=map.image
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d'), out=ctx.createImageData(width,height)
  for(let j=0;j<height;j++){
    const offset=4*j*width
    out.data.set(data.subarray(offset,offset+4*width),4*(height-j-1)*width)
  }
  for(let i=3;i<out.data.length;i+=4) out.data[i]=255
  ctx.putImageData(out,0,0)
  const a=document.createElement('a')
  a.download=name+'-basecolor.png'
  a.href=canvas.toDataURL()
  a.click()
}

// Separate pages keep small ironwork from consuming the wall texel budget.
// Process the two streaming waves independently, without rebuilding the plaza.
const visited=new WeakSet()
export function bakeDistrict(scene){
  const pages=new Map()
  scene.traverse(o=>{
    if(!o.isMesh || visited.has(o)) return
    const g=o.geometry
    const kind=o.userData.buildingBox?'instances':g.userData.structure
    if(!kind) return
    visited.add(o)
    if(o.isInstancedMesh){
      o.geometry=g.clone()
      o.geometry.userData={...g.userData,structure:kind}
    }
    if(!pages.has(kind)) pages.set(kind,[])
    pages.get(kind).push(o)
  })
  for(const [kind,objects] of pages){
    bakeBuilding(objects,['wall','rail','sculpt','instances'].includes(kind)?1024:512)
  }
}
