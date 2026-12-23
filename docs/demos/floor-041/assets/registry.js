import {bakeBuilding} from './materials/building.js'
import { propFinish } from './materials/workshop.js'
import { isLamp } from './materials/palette.js'
import {harbour,market as paintMarket,tide,stalls} from './signage.js'
import {createDetail,edges} from '../detail.js'
import { vineyard } from './vegetation/vines.js'
import { lavenderMaterial, lavenderShape } from './vegetation/lavender.js'
import { cups, bottles } from './tableware.js'
import { expansionExhibits, modelTools } from './expansion.js'
import { fruits } from './fruit.js'
import { cakes } from './confections.js'
import * as T from '../three.module.min.js'
import { coastalCats, residents } from '../cats.js'
import { species, forms, treeLibrary } from './vegetation/trees.js'
import { stoneSteps } from './architecture/stairs.js'
import { streetLamp } from './street/lamp.js'
import { fishingGear } from './maritime/gear.js'
import { plantSprays } from './vegetation/sprays.js'

import { townKit } from './town.js'
import { quayKit } from './maritime/quay.js'
import { boatKit } from '../fleet.js'
import { rounder } from './rounds.js'

function exhibit(category) {
  return (id,name,en,draw,forms=['標準']) => ({category,id,name,en,draw,forms})
}

const architecture = exhibit('建築'), street = exhibit('街景'), cafe = exhibit('咖啡屋')
const market = exhibit('市集'), fishing = exhibit('漁港'), garden = exhibit('植栽')
export const catalogue = [
  ...Object.entries(species).map(([id,[name,en]]) => ({id,name,en,category:'植栽',forms,tree:true})),
  garden('flowers','九重葛','Bougainvillea',({town})=>town.flowers(0,0,0)),
  garden('pot','青花瓷花盆','Porcelain planter',({town})=>town.pot(0,0)),
  {id:'cat',name:'海岸貓咪',en:'Coastal cats',category:'動物',forms:residents.map(c=>c.name)},
  architecture('steps','花岸石階','Garden steps',({kit},f)=>stoneSteps(kit)(0,0,0,f?3:1.5,f?5:3,2.4),['短階','長階']),
  architecture('cafe','三拱咖啡屋','Café des Chats',({town})=>town.cafe()),
  architecture('arch','石砌拱門','Masonry arch',({town})=>town.arch(0,0,0,2.04,.49,0xd9af82)),
  architecture('column','石砌廊柱','Arcade column',({town})=>town.column(0)),
  architecture('window','藍百葉窗','Shuttered window',({town})=>town.windowAt(0,0,0,1.35)),
  architecture('balcony','花箱陽台','Flower balcony',({town})=>town.balcony(0)),
  architecture('rail','鑄鐵欄杆','Cast iron railing',({town})=>town.railing(0,0,0,2.84)),
  architecture('wall','花園矮牆','Garden wall',({town})=>town.gardenWall(0,0,4,1.05)),
  architecture('paving','石灰岩地磚','Limestone paving',({paving})=>paving()),
  street('rock','海岸岩石','Coastal rock',({kit})=>kit.obj.detail.rock(0,0,0,1.6,.9,.32,0xbda796)),
  street('lamp','海港路燈・街燈','Harbour lamp',({kit})=>streetLamp(kit)(0,0,0)),
  street('wall-lamp','黃銅壁燈','Wall lantern',({town})=>town.wallLamp(0,0,0)),
  street('chime','玻璃風鈴','Glass chime',({quay})=>quay.chime(0,0,0,1)),
  street('lights','港灣燈串','Festoon lights',({town})=>town.swags([-3,1,0],[3,1,0],.65,16,true)),
  street('bench','海濱長椅','Waterfront bench',({town})=>town.bench(0)),
  street('port-sign','港口與潮汐牌','Port and tide signs',({town},f)=>{
    if(f<2) town.plaque(0,0,0,2.38,.632,c=>harbour(c,f===1))
    else town.plaque(0,0,0,1.59,.54,c=>tide(c,f===2?'WEST QUAY':'EAST CAPE'))
  },['白貓港','永夏碼頭','西碼頭','東岬']),
  street('stall-sign','市集招牌','Market signs',({town},f)=>town.plaque(0,0,0,1.38,.48,c=>paintMarket(c,f)),stalls.map(s=>s[0])),
  cafe('cat-sign','貓咪招牌','Cat sign',({town})=>town.catSign()),
  cafe('plaque','店名牌','Café plaque',({town})=>town.plaque(0,0,0,2.75,.62)),
  cafe('menu','菜單牌','Menu board',({town},f)=>f?town.coffeeMenu():town.menu(),['立式','掛牆']),
  cafe('terrace','露天雅座','Terrace setting',({town})=>town.terrace(0)),
  cafe('parasol','條紋陽傘','Striped parasol',({town})=>town.parasol(0)),
  cafe('table','咖啡圓桌','Café table',({town})=>town.table(0)),
  cafe('chair','曲木椅','Bentwood chair',({town})=>town.chair(0,-1)),
  cafe('pendant','吊燈','Pendant light',({town},f)=>f?town.globe(0):town.pendant(0),['鐵罩','圓燈']),
  cafe('counter','甜點櫃','Pastry counter',({town})=>town.counter(-19.1)),
  cafe('mug','金邊咖啡杯','Gilt coffee cup',({town},f)=>town.mug(0,0,0,f),cups.map(([name])=>name)),
  cafe('tart','檸檬塔','Lemon tart',({town})=>town.tart(0)),
  cafe('pastry','果醬蛋糕','Layer cake',({town},f)=>town.pastry(0,0,0,f),cakes),
  market('bottle','玻璃瓶','Bottled cordial',({town},f)=>town.bottle(0,0,-3,f),bottles.map(([name])=>name)),
  market('fruit','單顆水果','Individual fruit',({town},f)=>town.fruit(f,0,0,0,.36),fruits.map(([name])=>name)),
  market('produce','鮮果攤','Market fruit',({town},f)=>town.produce(f>>2,f%4,0,0),fruits.map(([name])=>name)),
  market('bread','麵包','Bread loaves',({town})=>town.produce(3,0,0,0)),
  fishing('crate','果商木箱','Fruit crate',({gear},f)=>gear.crate(0,0,0,0,!f),['滿箱','空箱']),
  fishing('trap','捕蝦籠','Lobster pot',({gear})=>gear.lobsterPot(0,0,0,0)),
  fishing('keg','纜繩木桶','Rope barrel',({quay})=>quay.keg(0,0)),
  fishing('ring','救生圈','Life ring',({quay,group})=>{quay.lifeRing(0,0,0);group.rotation.y=-Math.PI/2}),
  fishing('pile','繫船樁','Mooring pile',({quay},f)=>quay.pile(0,0,!!f),['纜繩','燈柱']),
  fishing('deck','棧橋木板','Pier decking',({quay})=>{for(let i=0;i<6;i++) quay.plank(0,0,i*.35,2.2,.35,i)}),
  fishing('skiff','近岸漁船','Fishing skiff',({boats},f)=>boats.skiff(f,[boats.teal,boats.indigo,boats.coral][f],false),['漁網','桅杆','紅舷']),
  fishing('sail','帆船','Sailing boat',({boats},f)=>boats.skiff(f,[boats.indigo,boats.coral,boats.teal,boats.gold][f],true),['靛藍','珊瑚','碧綠','金黃']),
  garden('grapes','紫葡萄','Grape bunch',({kit})=>vineyard(kit).bunch(0,0,0,0)),
  garden('vine','葡萄藤架','Grapevine trellis',({kit})=>{
    const row=vineyard(kit)
    for(const z of [-1.2,1.2])kit.cyl(0,.67,z,.071,1.67,0xbb7750)
    kit.rod([0,1.03,-1.2],[0,1.03,1.2],.048,0x714433)
    for(let i=0;i<2;i++)row.vine(0,0,i*1.2-.6,0,i)
  }),
  garden('lavender','薰衣草','Lavender',({kit})=>kit.mesh(lavenderShape(0),lavenderMaterial(),0,0,0)),
  ...expansionExhibits,
]

// Links reference the same exhibits, so a component can be inspected in isolation.
export function isBuilding(id){
  const entry=catalogue.find(a=>a.id===id)
  return ['建築','九區地標','海岸建築','山谷鐵路'].includes(entry?.category) && !['tram','falls'].includes(id)
    || id==='parasol' || id==='terrace'
}

export const components = {
  cafe: ['arch','column','window','balcony','rail','flowers','pot','wall-lamp','lights',
    'cat-sign','plaque','menu','terrace','pendant','counter','table','parasol','chair','tart','mug','pastry','bottle'],
  'beacon-bridge': ['lighthouse','lookout'],
  station: ['tram','viaduct','tunnel'],
  villa: ['house','footbridge','pile'],
  'shore-stall': ['crate','trap','fruit'],
  watermill: ['house'],
  house: ['trade-sign','courtyard'],
  balcony: ['rail','flowers'],
  wall: ['flowers'],
  pot: ['flowers'],
  steps: ['flowers'],
  terrace: ['parasol','table','chair','tart'],
  table: ['tart'],
  counter: ['bottle','mug','pastry'],
  vine: ['grapes'],
  produce: ['fruit'],
  pastry: ['fruit'],
}

// Preview adapter for the same parametric builders used by scenery and districts.
// Cache the previews, so browsing and generating thumbnails never rebuild them.
export function previewLibrary(surfaces, limestone) {
  const getTree = treeLibrary(), cache = new Map()
  const cube = new T.BoxGeometry(), sphere = new T.SphereGeometry(1,12,9)
  const cylinder = new T.CylinderGeometry(1,1,1,16), cone = new T.ConeGeometry(1,1,16)
  const round = rounder([sphere,cylinder,cone])
  const materials = new Map()
  const texture = (n,paint) => {
    const c = document.createElement('canvas')
    c.width = c.height = n
    paint(c.getContext('2d'),n)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    return map
  }
  const tools = modelTools(T, texture)
  const stone = new T.MeshStandardMaterial({map:limestone,roughness:.68,bumpMap:limestone,bumpScale:1.6})
  stone.onBeforeCompile=sh=>propFinish(sh,12,stone.color)
  function finish(color, food=false, kind=0) {
    const key=[color,food,kind].join('/')
    if (!materials.has(key)) {
      const metal = [0x183e54,0xf4b958,0xd49744,0x243d53,0xd09039,0xf0b858,0xac6a34].includes(color)
      const glass = isLamp(color)
      const mat = new T.MeshStandardMaterial({
        color, side:T.DoubleSide, roughness:metal ? .3 : .73, metalness:metal ? .8 : 0,
        emissive:glass?0xffab42:0, emissiveIntensity:.55,
      })
      mat.customProgramCacheKey=()=>food?'profile':'town'
      mat.onBeforeCompile = sh => {
        if (!food) surfaces.apply(sh,mat.color)
        propFinish(sh,glass?4:kind,mat.color)
      }
      materials.set(key,mat)
    }
    return materials.get(key)
  }
  let plantSeed = 41
  const sprays = plantSprays(T,texture,()=> (plantSeed=plantSeed*16807%2147483647)/2147483647)
  const spray = sprays.sprayGeometry(), plantMaterials = new Map()
  function build(id, form, lod) {
    if (species[id]) {
      const {geometry,material} = getTree(id,form,lod)
      return new T.Mesh(geometry,material)
    }
    const group = new T.Group()
    const detail=Object.hasOwn(edges,id) ? createDetail(group) : null
    const parts=[]
    const trim=new T.MeshStandardMaterial({roughness:.75})
    obj.detail=detail
    const food=['fruit','produce','tart','pastry','bread','bottle','mug','trade-sign','vine','grapes','lavender'].includes(id)
    function obj(g,color,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
      const mesh = new T.Mesh(g,finish(color,food || g.userData.smoothFinish, g.userData.workshop))
      mesh.position.set(x,y,z)
      mesh.scale.set(w,h,d)
      mesh.rotation.set(rx,ry,rz)
      if(obj.house) parts.push([obj.house,mesh,g===cube])
      else group.add(mesh)
      return mesh
    }
    const box = (...a) => obj(cube,...a), ball = (...a) => obj(sphere,...a)
    const cyl = (x,y,z,r,h,c) => obj(cylinder,c,x,y,z,r,h,r)
    function rod(a,b,r,c) {
      const p = new T.Vector3(...a), q = new T.Vector3(...b)
      const mesh = cyl(...p.clone().lerp(q,0.5).toArray(),r,p.distanceTo(q),c)
      mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.sub(p).normalize())
    }
    const rim = (x,y,z,r,t,c,rx=0,ry=0) => obj(new T.TorusGeometry(r,t,6,24),c,x,y,z,1,1,1,rx,ry)
    const frame = () => ({p:(x,y,z)=>[x,y,z],block:(c,x,y,z,w,h,d,roll)=>box(c,x,y,z,w,h,d,0,0,roll)})
    let seed = 41
    const rand = () => (seed=seed*16807%2147483647)/2147483647
    const cluster = (kind,x,y,z,w,h,ry=0,rz=0,rx=0) => {
      if (!plantMaterials.has(kind)) {
        const map = kind==='grove' || kind==='rose' ? sprays.canopy(kind) : sprays.bouquet(kind)
        plantMaterials.set(kind,new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.31,emissive:0x251814}))
      }
      const plant = mesh(spray,plantMaterials.get(kind),x,y,z)
      plant.scale.set(w,h,.87*w)
      plant.rotation.set(rx,ry,rz)
    }
    const mesh = (geometry,material,x,y,z) => {
      const o = new T.Mesh(geometry,material)
      o.position.set(x,y,z)
      group.add(o)
      return o
    }
    // Judge each piece against the exhibit: a bead on a cup fills the view, the
    // same bead on the café does not. Houses keep their budgeted scene cuts.
    function smooth() {
      const size = new T.Box3().setFromObject(group).getSize(new T.Vector3())
      const span = Math.max(size.x,size.y,size.z)
      group.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh) return
        const r = Math.max(o.scale.x,o.scale.z)
        o.geometry = round(o.geometry,Math.max(r,4*r/span))
      })
    }
    // Ring and barrel builders normally append their faces to the coast mesh.
    const faces = new Map()
    function face(id,color,a,b,c,d) {
      if (!faces.has(color)) faces.set(color,{positions:[],uv:[]})
      const {positions,uv} = faces.get(color)
      positions.push(...a,...b,...c,...a,...c,...d)
      const u = Math.hypot(...a.map((x,i)=>b[i]-x))
      const v = Math.hypot(...a.map((x,i)=>d[i]-x))
      uv.push(0,0,u,0,u,v,0,0,u,v,0,v)
    }
    const kit = {T,group,frame,ball,leaf:ball,box,cyl,rod,rim,obj,sphere,cone,cluster,face,rand,rnd:rand,texture,mesh}
    const gear = fishingGear(kit), town = townKit(kit), quay = quayKit(kit)
    const boats = ['skiff','sail'].includes(id) ? boatKit({T,scene:group,twilight:{value:0}}) : null
    const paving = () => mesh(new T.BoxGeometry(3.2,.1,3.2),stone,0,0,0)
    catalogue.find(entry=>entry.id===id).draw({kit,gear,town,quay,boats,group,paving,tools,trees:getTree},form)
    smooth()
    if(detail){
      for(const [house,mesh,box] of parts){
        mesh.updateMatrix()
        detail.trim(house,mesh.geometry,box,trim,mesh.matrix,mesh.material.color)
      }
      detail.update({position:new T.Vector3()},lod)
    }
    for (const [color,{positions,uv}] of faces) {
      const g = new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.computeVertexNormals()
      mesh(g,finish(color),0,0,0)
    }
    if(isBuilding(id)){
      const surfaces=[]
      group.traverse(o=>{
        if(!o.isMesh || !o.material.isMeshStandardMaterial && !o.material.isMeshPhongMaterial) return
        const g=o.geometry
        if(g.type==='BoxGeometry' && o.isInstancedMesh){
          o.geometry=g.clone()
          o.geometry.userData={...g.userData,structure:'instances'}
        }else if(['CylinderGeometry','ConeGeometry','SphereGeometry'].includes(g.type) &&
                  !o.isInstancedMesh && Math.max(o.scale.x,o.scale.z)>.085 && o.scale.length()>.35){
          o.geometry=g.clone()
          o.geometry.userData={...g.userData,structure:'round'}
        }else if(g.type==='BoxGeometry' && !o.isInstancedMesh && o.scale.length()>.33){
          o.geometry=g.clone()
          o.geometry.userData={...g.userData,structure:'box'}
        }else if(g.userData.structure==='cloth' || g.userData.structure==='roof' || g.userData.structure==='arch'){
          o.geometry=g.clone()
        }
        if(o.geometry.userData.structure) surfaces.push(o)
      })
      group.userData.albedo=bakeBuilding(surfaces,1024)
    }
    return group
  }
  // A single rig supplies both the thumbnail and the live turntable.
  let herd
  const catModel = new T.Group()
  function catPreview(form) {
    herd ??= coastalCats({T,scene:catModel})
    const pose = (act,t) => herd.previewCat(form,act,t)
    pose('stand',0.45)
    const bounds = new T.Box3()
    let triangles = 0
    catModel.traverseVisible(o=>{
      if (!o.isMesh || o.material.transparent || o.count===0) return
      // Recompute the standing bounds after the shared rig changes coats.
      if (o.isInstancedMesh) o.computeBoundingBox()
      else o.geometry.computeBoundingBox()
      bounds.expandByObject(o)
      triangles += Math.min(o.geometry.drawRange.count,(o.geometry.index ?? o.geometry.attributes.position).count)/3*(o.isInstancedMesh ? o.count : 1) * (o.isInstancedMesh ? o.count : 1)
    })
    return {model:catModel, size:bounds.getSize(new T.Vector3()), triangles, pose}
  }
  return (id, form=0, lod=0) => {
    if (id==='cat') return catPreview(form)
    const key = [id,form,lod].join('/')
    if (!cache.has(key)) {
      const model = new T.Group()
      model.add(build(id,form,lod))
      model.userData.albedo=model.children[0].userData.albedo
      let triangles = 0
      model.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = true
        o.receiveShadow = !species[id]
        triangles += Math.min(o.geometry.drawRange.count,(o.geometry.index ?? o.geometry.attributes.position).count)/3*(o.isInstancedMesh ? o.count : 1)
      })
      const bounds = new T.Box3().setFromObject(model)
      const size = bounds.getSize(new T.Vector3())
      model.position.copy(bounds.getCenter(new T.Vector3())).negate()
      model.position.y = -bounds.min.y
      cache.set(key,{model,size,triangles})
    }
    return cache.get(key)
  }
}
