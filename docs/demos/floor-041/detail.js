import {workshop} from './assets/materials/workshop.js'
import {catchLamps} from './assets/materials/evening.js'
import { isLamp } from './assets/materials/palette.js'
import {residenceRelief,reliefMaterial} from './assets/architecture/residence.js'
import {lampParts} from './assets/street/lamp.js'
import * as T from './three.module.min.js'

const limits={house:[15000,4000,800,150],rock:[600,180,48,12],lamp:[3600,300,60,12]}
export const edges={house:[48,120,260],rock:[36,104,220],lamp:[36,92,196]}
export const detailLevel=(kind,distance)=>edges[kind].filter(c=>distance>c).length
const cost=g=>(g.index?.count ?? g.attributes.position.count)/3

// All levels share a silhouette. Fractures follow the same deterministic field
// so that a coarser shoreline does not move as the camera crosses a threshold.
function boulder(level,seed) {
  const g=level===3 ? new T.BoxGeometry() :
    level===2 ? new T.SphereGeometry(1,8,4).toNonIndexed() :
    new T.IcosahedronGeometry(1,[4,2][level])
  const p=g.attributes.position, colors=[]
  const v=new T.Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).normalize()
    const {x,y,z}=v
    const bed=Math.sin(12*y+2*x+seed)
    const split=Math.sin(5*x+3*z+seed)*Math.cos(4*z-y*3)
    const scale=(level===3 ? 1.19 : 1)+.13*split+.045*bed
    const bevel=a=>Math.sign(a)*Math.pow(Math.abs(a),.74)
    p.setXYZ(i,bevel(x)*scale+.11*y,.15+.85*bevel(y)*scale+.1*x,.81*bevel(z)*scale)
    const dry=.69+.2*y+.08*bed+.09*split
    colors.push(dry,dry*.97,dry*.94)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}

// Separate parts keep the glass, brass and iron edges crisp at eye level.
function nearLamp() {
  const position=[], normal=[], color=[], lit=[]
  for(const [g,hex] of lampParts){
    const part=g.toNonIndexed(), tint=new T.Color(hex).toArray()
    position.push(...part.attributes.position.array)
    normal.push(...part.attributes.normal.array)
    for(let i=0;i<part.attributes.position.count;i++){color.push(...tint);lit.push(isLamp(hex) ? 1 : 0)}
  }
  const g=new T.BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,color}))
    g.setAttribute(name,new T.Float32BufferAttribute(data,3))
  g.setAttribute('lit',new T.Float32BufferAttribute(lit,1))
  return g
}

function lamp(level) {
  if(level===0) return nearLamp()
  const outline=[
    [.21,0],[.21,.08],[.16,.12],[.14,.44],[.11,.49],[.075,.66],
    [.073,2.8],[.13,2.91],[.22,3],[.27,3.03],[.19,3.08],[.22,3.59],
    [.37,3.61],[.37,3.66],[.23,3.72],[.1,3.9],[.07,4.03],[0,4.16],
  ]
  const rings=[outline,[0,3,5,6,9,10,11,12,13,15,17].map(i=>outline[i]),
    [5,6,10,11,12,17].map(i=>outline[i]),[[.088,0],[.088,3.03],[.23,3.75]]][level]
  if(level===2) rings[0]=[.1,0]
  const sides=[0,14,6,3][level]
  const g=new T.LatheGeometry(rings.map(([x,y])=>new T.Vector2(x,y)),sides)
  const colors=[], lit=[]
  for(let i=0;i<=sides;i++) for(const [,y] of rings){
    const glass=y>=3.06 && y<=3.6 || level===3 && y>3
    const color=glass ? 0xffde91 : y>3.95 || y===3.03 ? 0xd09039 : 0x19354b
    colors.push(...new T.Color(color).toArray())
    lit.push(glass ? 1 : 0)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('lit',new T.Float32BufferAttribute(lit,1))
  return g
}

export function createDetail(scene,dusk) {
  const relief=reliefMaterial()
  const groups=[], pools=new Map(), last=new T.Vector3(Infinity,0,0)
  const rocks=Array.from({length:4},(_,seed)=>[0,1,2,3].map(i=>boulder(i,seed)))
  const lamps=[0,1,2,3].map(lamp)
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.84})
  stone.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 coastPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n coastPoint=(instanceMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader='varying vec3 coastPoint;\n'+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float wet=1.-smoothstep(-1.18,-.63,coastPoint.y+.05*sin(coastPoint.x*6.));
      float roughnessFactor=mix(.85,.23,wet);
      diffuseColor.rgb*=1.-.44*wet;
    `)
    workshop(sh,'craft=position;',`
      float grain=sampleCraft((craft.xz+craft.y*vec2(.63,.84))*1.6,7.);
      diffuseColor.rgb*=1.+strength*.68*grain;
      bump=grain*.002;
    `)
  }
  const iron=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.35})
  iron.onBeforeCompile=sh=>{
    sh.vertexShader='attribute float lit;varying float lampLit;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n lampLit=lit;')
    sh.fragmentShader='varying float lampLit;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance+=smoothstep(.73,.97,lampLit)*vColor.rgb*.8;')
    workshop(sh,'craft=position;',`
      float gold=step(vColor.b,vColor.r);
      float grain=sampleCraft((craft.xy+craft.z*vec2(.63,.84))*3.,gold);
      float glass=smoothstep(.73,.97,lampLit);
      diffuseColor.rgb*=1.+strength*.73*grain*(1.-glass);
      metalnessFactor=mix(metalnessFactor,gold*.92*(1.-glass),strength);
      roughnessFactor=mix(roughnessFactor,.43-.11*gold-.22*grain,strength);
      bump=grain*.0006*(1.-glass);
    `)
  }
  if(dusk) for(const mat of [stone,iron]) catchLamps(mat,dusk,.9)
  function group(kind,x,y,z){
    last.x=Infinity
    const item={kind,center:new T.Vector3(x,y,z),level:-1,parts:[],used:[0,0,0,0]}
    groups.push(item)
    return item
  }
  // Compact only the index buffer when a house enters or leaves LOD3.
  // Unrelated quads in the same block keep their original indices.
  const blocks=new Set(), changed=new Set()
  function facades(g,houses){
    const original=g.index.array.slice(), uv=g.attributes.uv
    function refresh(){
      let cursor=0, offset=0
      function copy(indices){
        g.index.array.set(indices,offset)
        offset+=indices.length
      }
      for(const house of houses){
        if(house.level!==3) continue
        copy(original.subarray(cursor,house.start*6))
        copy(house.skyline)
        cursor=house.end*6
      }
      copy(original.subarray(cursor))
      g.setDrawRange(0,offset)
      g.index.needsUpdate=true
    }
    for(const house of houses){
      const shell=[], shutters=[]
      for(let i=house.start;i<house.end;i++){
        const tile=Math.floor(uv.getX(i*4)*4)+4*Math.floor((1-uv.getY(i*4))*4)
        const target=tile===10 ? shutters : shell
        target.push(...original.subarray(i*6,i*6+6))
      }
      // Keep doors and windows on every side. Add shutter pairs evenly.
      const pairs=Math.min(shutters.length/12,Math.max(0,Math.floor((414-shell.length)/12)))
      house.skyline=shell
      for(let i=0;i<pairs;i++){
        const k=Math.floor(i*shutters.length/(12*pairs))*12
        house.skyline.push(...shutters.slice(k,k+12))
      }
      house.used.fill(2*(house.end-house.start))
      house.used[3]=house.skyline.length/3
      house.refresh=refresh
    }
  }
  function part(item,variants,mat,matrix,color){
    last.x=Infinity
    item.pending=true
    const levels=variants.map((g,i)=>{
      // Prefer a cheaper profile over losing a whole window sill or rail.
      if(g && i===0 && item.used[0]+cost(g)>limits[item.kind][0]) g=variants[1]
      if(!g || item.used[i]+cost(g)>limits[item.kind][i]) return null
      item.used[i]+=cost(g)
      if(!pools.has(g)) pools.set(g,{g,mat,list:[],dirty:new Set()})
      return pools.get(g)
    })
    item.parts.push({levels,matrix,color,pool:null})
  }
  const dowel=new T.CylinderGeometry(1,1,1,6,1,true)
  function trim(house,g,box,material,matrix,color){
    const e=matrix.elements
    const size=[0,4,8].map(i=>Math.hypot(e[i],e[i+1],e[i+2]))
    const span=Math.max(...size), thickness=Math.min(...size)
    const middle=box ? g : dowel
    const distant=span>1.05 && thickness>.08 ? middle : null
    const skyline=box && span>3 && thickness>.14 ? g : null
    part(house,[g,middle,distant,skyline],material,matrix,color)
  }
  function rock(x,y,z,r,h,a,color){
    const matrix=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(r,r*h,r)).setPosition(x,y,z)
    part(group('rock',x,y,z),rocks[Math.abs(Math.floor(x+z))%4],stone,matrix,new T.Color(color))
  }
  function post(x,y,z,height=4.16){
    const matrix=new T.Matrix4().makeScale(1,height/4.16,1).setPosition(x,y,z)
    part(group('lamp',x,y+height*.5,z),lamps,iron,matrix,new T.Color(0xffffff))
  }
  // Pools stay dense. The last piece fills the slot of one that leaves, so a
  // level change writes only the instances that moved.
  function place(pool,slot,piece){
    pool.list[slot]=piece
    piece.slot=slot
    piece.pool=pool
    pool.dirty.add(slot)
  }
  function drop(pool,piece){
    const end=pool.list.pop()
    if(end!==piece) place(pool,piece.slot,end)
    piece.pool=null
  }
  function update(camera,forced){
    if(last.distanceToSquared(camera.position)<.25) return
    last.copy(camera.position)
    for(const item of groups){
      const distance=item.center.distanceTo(last), cuts=edges[item.kind], i=item.level
      if(!item.pending && i>=0 && distance>(cuts[i-1]??0)-2 && distance<(cuts[i]??Infinity)+2) continue
      item.level=forced ?? detailLevel(item.kind,distance)
      if(item.windows && item.level===0 && !item.relief){
        const geometry=residenceRelief(item,limits.house[0]-item.used[0])
        item.relief=new T.Mesh(geometry,relief)
        item.relief.castShadow=item.relief.receiveShadow=true
        item.used[0]+=cost(geometry)
        scene.add(item.relief)
      }
      if(item.relief) item.relief.visible=item.level===0
      if(item.refresh && (i===3 || item.level===3)) blocks.add(item.refresh)
      for(const piece of item.parts){
        // Loading can add a part after its house has a level. Only a placed piece has a pool to leave.
        const prev=piece.pool, next=piece.levels[item.level]
        if(prev===next) continue
        if(prev){drop(prev,piece);changed.add(prev)}
        if(next){place(next,next.list.length,piece);changed.add(next)}
      }
      item.pending=false
    }
    for(const refresh of blocks) refresh()
    blocks.clear()
    for(const pool of changed){
      const {g,list,mat,dirty}=pool
      let mesh=pool.mesh
      if(!list.length){dirty.clear(); if(mesh) mesh.visible=false; continue}
      if(!mesh || mesh.instanceMatrix.count<list.length){
        if(mesh){scene.remove(mesh);mesh.dispose()}
        const size=Math.ceil(list.length*1.25)
        mesh=pool.mesh=new T.InstancedMesh(g,mat,size)
        mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(size*3),3)
        // Each pool spans the town, so culling it by its bounds never pays.
        mesh.boundingSphere=new T.Sphere(new T.Vector3(),1000)
        mesh.castShadow=mesh.receiveShadow=true
        scene.add(mesh)
        list.forEach((_,slot)=>dirty.add(slot))
      }
      mesh.visible=true
      mesh.count=list.length
      for(const slot of dirty){
        if(slot>=list.length) continue
        list[slot].matrix.toArray(mesh.instanceMatrix.array,slot*16)
        list[slot].color.toArray(mesh.instanceColor.array,slot*3)
      }
      dirty.clear()
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
    }
    changed.clear()
  }
  function stats(){
    const result={}
    for(const {kind,level,used} of groups){
      const row=result[kind]??={counts:[0,0,0,0],peak:[0,0,0,0]}
      if(level>=0) row.counts[level]++
      used.forEach((n,i)=>row.peak[i]=Math.max(row.peak[i],n))
    }
    return result
  }
  return {groups,facades,group,trim,part,post,rock,update,stats}
}
