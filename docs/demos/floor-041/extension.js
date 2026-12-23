import { dressSquares, addCourts } from './courtyards.js'
import { cliffWalk } from './cliffwalk.js'
import { plantYards, dressLawns, dressSlopes, dressStations } from './yards.js'
import { landscape } from './landscape.js'
import { layStreets } from './streets.js'
import { poolHeight, valleyHeight, valleyBlocked, pools, springView } from './valley.js'
import { railLot, railDistance, railHeight, railBlocked, railWalkY, stations, platforms, railAt } from './rail.js'

import { landmarkLot, createLandmarkTerrain, buildLandmarks, landmarkStops } from './landmarks.js'
import { districtMaterial, addTerrainTiles } from './paving.js'
import { buildCrossings } from './crossings.js'
import { groundLines } from './ground-lines.js'
import { createRiver, riverWater, dressBanks, riverDistance, lakeDepth, lakeLevel } from './river.js'
import { createGrading } from './grading.js'
import { laySurf } from './surf.js'
import { createRoadbed } from './roadbed.js'
import { dressRoads } from './roadside.js'
import { jetties, dressIslands } from './fishing.js'
import { dressCommons } from './commons.js'
import { dressQuarters } from './quarters.js'
import { createMeadow } from './meadow.js'
import { lavenderField } from './assets/vegetation/lavender.js'
import { butterflies } from './assets/butterflies.js'
import { droplets } from './assets/motion.js'
import { wallFields } from './fields.js'
import { layBallast } from './ballast.js'
import { evenGrass } from './turf.js'
import { headland } from './headland.js'
import { seaWall } from './seawall.js'
import { bushes } from './assets/vegetation/bushes.js'

// Land as 0 to 255, averaged over a little more than a metre.
function softEdge(pixels, size) {
  const count = size * size, wide = new Uint16Array(count), out = new Uint8Array(count)
  const last = size - 1
  for (let j = 0; j < size; j++) {
    const row = j * size
    for (let i = 0; i < size; i++) {
      const a = Math.max(0, i - 2), b = Math.max(0, i - 1), c = Math.min(last, i + 1), d = Math.min(last, i + 2)
      wide[row + i] = pixels[4 * (row + a) + 3] + pixels[4 * (row + b) + 3] + pixels[4 * (row + i) + 3] +
        pixels[4 * (row + c) + 3] + pixels[4 * (row + d) + 3]
    }
  }
  for (let j = 0; j < size; j++) {
    const row = j * size, a = Math.max(0, j - 2) * size, b = Math.max(0, j - 1) * size
    const c = Math.min(last, j + 1) * size, d = Math.min(last, j + 2) * size
    for (let i = 0; i < size; i++)
      out[row + i] = (wide[a + i] + wide[b + i] + wide[row + i] + wide[c + i] + wide[d + i]) / 25
  }
  return out
}

// The planned neighbourhoods around the playable coast. Keep the original
// quay, stairs, ferry, lighthouse, cats and their collision code intact.
export async function addDistricts(T, scene, kit, plant, options) {
  const {stage, pause, capture} = options
  // Green leaf shapes become leafy clumps out here. Pale ones stay as stones.
  const plain = options.batch.leaf
  options = {...options, batch:{...options.batch,leaf:(c,x,y,z,a,b,d,...turn) => {
    const green = (c>>8&255)>(c>>16&255)*.98
    if (!green) return plain(c,x,y,z,a,b,d,...turn)
    options.batch.obj(bushes[Math.abs(Math.floor(x*7+z*3))%3],c,x,y,z,a,b,d,...turn)
  }}}
  const { ground, boxes, trees, bridges, streetStart } = await options.districtData ?? await (await fetch(new URL('./blockout.json', import.meta.url))).json()
  const saved = await options.prebuilt
  const lines = await groundLines()
  stage('district data')
  const size = 1920
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = size
  const ctx = sheet.getContext('2d')
  ctx.setTransform(4, 0, 0, 4, 960, 880)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = '#a9dce7'
  ctx.fillRect(-240, -220, 480, 480)
  let base
  for(const [index, [d,fill,stroke,width]] of ground.entries()){
    if(index === streetStart) base = ctx.getImageData(0,0,size,size).data
    // Cartographic foam marks must not punch walkable strips into the lake.
    if (stroke === '#f2fffc' || stroke === '#d3f1ec') continue
    if(typeof d==='number'){
      ctx.beginPath();ctx.arc(d,fill,stroke,0,Math.PI*2);ctx.fillStyle=width;ctx.fill()
      continue
    }
    const path=new Path2D(d)
    if(fill!=='none'){ctx.fillStyle=fill;ctx.fill(path)}
    if(stroke!=='none' && width){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(path)}
  }

  // Cut out the detailed scene. Three short landings splice the plan onto
  // the upper stair, middle lemon terrace and east side of the lookout.
  // World metres. Follow the orchard terraces down to the fishing inlet,
  // then turn both headlands back into the SVG coast below the waterline.
  // Keep the five landing thresholds fixed while varying the bank width.
  const inlets = new Path2D(`
    M-61 -54 V-18 L-65 -16 V-13 Q-61 -11 -61 -6
    C-61 0 -55 1 -57 6 S-64 12 -62 17
    C-60 22 -64 23 -61 28 S-60 34 -65 38
    Q-67 41 -73 42 L-73 55 H76 V35
    Q74 33 76 31 V28 Q72 26 76 24
    V14 Q76 11 72 10 C65 8 73 3 67 0
    Q62 -3 64 -9 Q66 -14 61 -18 V-54 Z
    M-31 65 H48.5 V94.6 H-31 Z`)
  ctx.save()
  ctx.clip(inlets)
  ctx.clearRect(-74,-54,158,150)
  ctx.restore()
  ctx.fillStyle = '#f6d595'
  ctx.fillRect(-3.2, -65, 6.4, 17)
  ctx.fillRect(-3.1, -48, 1.4, 1.6)
  ctx.fillRect(-89, -15.8, 27, 1.95)
  ctx.fillRect(72.5, 28.15, 16.5, 3.55)
  ctx.fillRect(-34, 91, 3.4, 3)
  ctx.fillRect(48.1, 91, 4, 3)

  // Retain the simulated sea between the new islands. Keep lake and stream
  // surfaces inland, but exclude them from the pedestrian mask.
  const image = ctx.getImageData(0, 0, size, size)
  const pixels = image.data
  // Restore channels under the three-dimensional spans. Roads in the
  // master drawing continue through the bridges for cartographic clarity.
  for(const [x,z,u,v] of bridges) {
    const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    for(let a=.6;a<len-.6;a+=.16) for(let b=-3.6;b<3.6;b+=.16) {
      const i=Math.floor((240+x+(a*dx-b*dz)/len)*4)
      const j=Math.floor((220+z+(a*dz+b*dx)/len)*4)
      const k=4*(i+size*j)
      if(z<37 || base[k+2]-base[k]>=42) pixels.set(base.subarray(k,k+4),k)
    }
  }
  const roadEdge = lines.raster(0, size)
  const mask = new Uint8Array(size * size)
  const streets = new Uint8Array(size * size)
  // Keep collision independent of the painted road and field colours.
  let seed = 41
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const crops = new Uint8Array(size * size)
  const clamp = t => Math.min(1, Math.max(0, t))
  for (let i = 0; i < mask.length; i++) {
    const k = 4 * i
    const water = pixels[k + 2] - pixels[k] >= 42
    if (water && i >= 4 * 209 * size) pixels[k + 3] = 0
    mask[i] = !water && pixels[k + 3] > 128
    if (!mask[i]) continue
    const r = pixels[k], g = pixels[k + 1], b = pixels[k + 2]
    const u = i % size, v = Math.floor(i / size)
    const road = roadEdge[i]
    streets[i] = road < 0 || r > 248 && g > 220 && !(r === 255 && g === 237 && b === 180)
    // The kerb in paving.js covers the seam, so carry the stone just past it.
    if (road < .3) {
      const tone = .97 + (random() - .5) * .05
      pixels[k] = 214 * tone
      pixels[k + 1] = 197 * tone
      pixels[k + 2] = 170 * tone
      continue
    }
    const grass = g > r && g > b
    // Lay the planned golden roads in warm grey stone. Keep the beach sand.
    if (r > g && g > b && r-b > 50 && !(u < 4*99 && v > 4*288) && !(r===255 && g===237 && b===180)) {
      const light = .3*r + .6*g + .1*b
      pixels[k] = light*.95
      pixels[k + 1] = light*.89
      pixels[k + 2] = light*.86
    }
    const lavender = b > g && b > r && r > 180
    if (r===255 && g===237 && b===180) crops[i] = 4
    if (r===203 && b===223) crops[i] = 1
    if (r===200 && g===217 && b===140) crops[i] = 2
    if (r===163 && g===202 && b===129) crops[i] = 3
    const rows = lavender || crops[i]===2
    let shade = .92 + (random() - .5) * .065
    if (rows) shade *= .81 + .11 * Math.cos((u*.25 + v*.12)*2.51)
    if (grass) shade *= .78 + .06 * Math.sin(u * .11) * Math.sin(v * .07)
    // Sun-bleached drifts vary the wide lawns without changing their road mask.
    const dry = grass ? clamp(.5*(Math.sin(u*.017+1.8*Math.sin(v*.013))+Math.sin(v*.023+u*.007))) : 0
    // paving.js draws the rows of a lavender field over this violet.
    if (crops[i]===1) { pixels[k] = 150*shade; pixels[k+1] = 112*shade; pixels[k+2] = 186*shade; continue }
    pixels[k] *= shade * (grass ? .82 + .06*dry : 1)
    pixels[k + 1] *= shade
    pixels[k + 2] *= shade * (grass ? .69 - .14*dry : .91)
  }
  evenGrass(pixels,mask,crops,size)
  // Round the cells of the shoreline. The ground is cut along the middle of
  // this soft edge and the bank below follows the same line.
  const coast = softEdge(pixels, size)
  // The land carries on past the frame as the outer headland, so it has no edge there.
  const framed = v => [v<4*420, v<4*279]
  for (let i = 0; i < size; i++) for (let j = 0; j < 8; j++) {
    coast[j*size+i] = coast[8*size+i]
    const [west,east] = framed(i)
    if (west) coast[i*size+j] = coast[i*size+8]
    if (east) coast[i*size+size-1-j] = coast[i*size+size-9]
  }
  const surface = new ImageData(new Uint8ClampedArray(pixels), size, size)
  for (let i = 0; i < coast.length; i++) {
    if (coast[i] === 255) continue
    const k = 4 * i, data = surface.data
    if (!pixels[k+3]) { data[k] = 176; data[k+1] = 158; data[k+2] = 124 }
    data[k+3] = coast[i]
  }
  ctx.putImageData(surface, 0, 0)
  // The uphill verge behind the upper row is visible but not walkable.
  ctx.fillStyle = '#b6c99d'
  ctx.fillRect(-65, -54, 61.8, 6)
  ctx.fillRect(3.2, -54, 56.8, 6)
  const tex = new T.CanvasTexture(sheet)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  // Sample the actual sand-to-sea transition once per raster row. The
  // illustrated margin between the two outlines belongs to the wet sand.
  const shore = new Float32Array(size)
  for(let j=4*(220+74);j<4*(220+179);j++) {
    const row=j*size
    for(let i=4*24;i<4*99;i++){
      if(crops[row+i]!==4)continue
      let end=i
      while(end<4*102 && mask[row+end])end++
      if(end>=4*102 || end-i>4*25)break
      shore[j]=end/4-240
      for(let k=i;k<end;k++)if(!streets[row+k])crops[row+k]=4
      break
    }
  }
  // How much of the ground is beach, blurred over a few metres. It carries the
  // slope into the sea and frays the edge between the sand and the grass.
  const beach = {x:-222, z:62, w:96, h:126}
  const beachCells = new Float32Array(beach.w*beach.h), seaCells = beachCells.slice().fill(9)
  for (let j=0;j<beach.h;j++) for (let i=0;i<beach.w;i++) {
    let sum=0
    for (let v=-2;v<=2;v+=.5) for (let u=-2;u<=2;u+=.5)
      if (crops[Math.floor((beach.z+j+v+220)*4)*size+Math.floor((beach.x+i+u+240)*4)]===4) sum++
    beachCells[j*beach.w+i]=sum/81
    for (let v=-5;v<=5;v+=.5) for (let u=-5;u<=5;u+=.5)
      if (!mask[Math.floor((beach.z+j+v+220)*4)*size+Math.floor((beach.x+i+u+240)*4)])
        seaCells[j*beach.w+i]=Math.min(seaCells[j*beach.w+i],Math.hypot(u,v))
  }
  function beachAt(x,z,cells=beachCells,outside=0) {
    const u=x-beach.x, v=z-beach.z, i=Math.floor(u), j=Math.floor(v)
    if (i<0 || j<0 || i>=beach.w-1 || j>=beach.h-1) return outside
    const c=(a,b)=>cells[(j+b)*beach.w+i+a], s=u-i, t=v-j
    return (c(0,0)*(1-s)+c(1,0)*s)*(1-t)+(c(0,1)*(1-s)+c(1,1)*s)*t
  }
  const seaAt=(x,z)=>beachAt(x,z,seaCells,9)
  function naturalHeight(x, z) {
    // Match original landing heights in metres, easing into the new hills.
    const north = Math.max(0, -z - 48)
    const ridge = 15.2 * clamp((-z - 10) / 38) + north * .20
    const west = 7.68 * clamp((z + 45) / 29) * clamp((4 - z) / 18)
    const westBlend = clamp((-x - 48) / 14) * clamp((102 + x) / 22)
    const south = 8.2 * clamp(1 - Math.abs(z - 92.5) / 31) * clamp((84 - Math.abs(x)) / 24)
    const island = 7 * clamp(1 - ((x - 171) / 46)**2 - ((z - 132) / 28)**2)
    const east = 1.62 * clamp((x - 67.5) / 5) * clamp((101 - x) / 17) * clamp(1 - Math.max(0, Math.abs(z - 30) - 3) / 12)
    if (x < beach.x+beach.w && z > beach.z && z < beach.z+beach.h) {
      // Soft landing for the beach. The sand runs down under the tide line.
      const near=clamp(1-(seaAt(x,z)-.4)/4.6)
      const slope=near && near*near*clamp(3*Math.max(beachAt(x,z),beachAt(x-2,z),beachAt(x+2,z),beachAt(x,z-2),beachAt(x,z+2)))
      if (slope || z>77) return -1.34*slope
    }
    const cape = 10.8*clamp((x-105)/68)*clamp((z+24)/63)*clamp((90-z)/26)
    const hills = clamp((-z-60)/60)*clamp((86-x)/52)
    const folds = hills*(2.7*Math.sin(x*.046+z*.052)+2.1*Math.cos(z*.084-x*.025))
    const y = Math.max(ridge+folds, west * westBlend, south, island, east, cape)
    return x > 82 && z < -50 ? valleyHeight(x, z, y) : y
  }
  const graded = createLandmarkTerrain(naturalHeight)
  const river = createRiver((x,z) => poolHeight(x,z,railHeight(x,z,graded(x,z))),bridges)
  // Each house gets a level plot once its place is known.
  let grade = (x,z,y) => y
  // Bridges, tracks, landmarks and the old town fix the height of a road.
  const nearBridge = (x,z) => bridges.some(([a,b,u,v]) => {
    const dx=u-a, dz=v-b, t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz))
    return Math.hypot(x-a-t*dx,z-b-t*dz)<4
  })
  const roadbed = createRoadbed(river.height,lines.road,(x,z) =>
    (x>-66 && x<77 && z>-56 && z<56) || (x>-92 && x<-60 && z>-19 && z<-12) || (z>60 && z<102 && x>-40 && x<59) ||
    railLot(x,z,-.6) || landmarkLot(x,z,.5) || riverDistance(x,z)<3.6 || nearBridge(x,z) ||
    pools.some(([a,b,r]) => Math.hypot(x-a,z-b)<r+2.5), saved?.roadbed)
  // The track bed keeps its own grade. Streets and plots yield to it.
  const elevation = (x,z) => {
    const y = river.height(x,z), t = clamp((railDistance(x,z,4.2)-1.9)/2.3)
    return t ? y+(grade(x,z,y+roadbed(x,z))-y)*t*t*(3-2*t) : y
  }
  stage('ground raster')
  await pause()
  // A planter fills the gap beside the west road at the old terrace.
  options.batch.box(0xcbb28a,-63.95,7.35,-16.75,3.1,1.5,2)
  options.batch.box(0xe2d3b4,-63.95,8.12,-16.75,3.3,.12,2.2)
  options.batch.box(0x5b4634,-63.95,8.15,-16.75,2.8,.1,1.7)
  for (let k=0;k<5;k++) options.batch.leaf([0x6f9143,0x5b8241][k%2],-65.05+k*.55,8.4,-16.75+.35*(k%2?1:-1),.5,.42,.45,0,k)
  for (let k=0;k<3;k++) options.batch.cluster(k%2?'lemon':'pink',-64.85+k*.9,8.75,-16.75,1,.9,0,k,-1.4)
  for (let z=-17.75;z<-15.7;z+=.25) for (let x=-65.55;x<-62.3;x+=.25) mask[Math.floor((z+220)*4)*size+Math.floor((x+240)*4)]=0
  const landmarks = buildLandmarks({T,scene,kit,plant,elevation,...options})
  const crossing = buildCrossings(bridges,elevation,kit,options.batch)
  // Boulders on the shore stay below the planks of a pier or bridge.
  const rock=kit.rock
  kit.rock=(x,y,z,r,ratio,...rest) => {
    const deck=crossing(x,z,.75*r), over=deck===null ? 0 : y+r*ratio-deck+.4
    return rock(x,over>0 ? y-over : y,z,r,ratio,...rest)
  }
  // A lamp at the far corner of every jetty guides the boats in at night.
  for (const [i,[x,z,u,v]] of [[-186.4,38.5,-165,36],[-144,9,-151,23],[-178,8,-167,19],...jetties].entries()) {
    const length=Math.hypot(u-x,v-z), dx=(u-x)/length, dz=(v-z)/length, side=i%2 ? 1.08 : -1.08
    const X=u-dx*.45-dz*side, Z=v-dz*.45+dx*side
    options.batch.obj.detail?.post(X,(crossing(X,Z,.3) ?? .3)-.04,Z,2.75)
  }
  stage('landmarks')
  await pause()
  const terrain = new T.PlaneGeometry(480, 480, 480, 480).rotateX(-Math.PI/2).translate(0, 0, 20)
  const pos = terrain.attributes.position
  const sand = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const x=pos.getX(i), z=pos.getZ(i)
    pos.setY(i,saved ? saved.heights[i] : elevation(x,z))
    // The wet strip past the tide line belongs to the nearest sand.
    sand[i]=seaAt(x,z)<1.6 ? Math.min(1,1.6*Math.max(beachAt(x,z),beachAt(x-1.5,z),beachAt(x+1.5,z),beachAt(x,z-1.5),beachAt(x,z+1.5))) : beachAt(x,z)
  }
  terrain.setAttribute('beach',new T.BufferAttribute(sand,1))
  // An offline build learns the plots later and then lays the ground again.
  function regrade(parcels) {
    grade = createGrading(parcels,lines.road,riverDistance)
    if (saved) return
    for (let i = 0; i < pos.count; i++) pos.setY(i,elevation(pos.getX(i),pos.getZ(i)))
    pos.needsUpdate = true
    if (capture) Object.assign(capture, {heights:Float32Array.from(sand, (_,i)=>pos.getY(i)), roadbed:roadbed.edge})
    terrain.computeVertexNormals()
  }
  if (saved) regrade(saved.parcels)
  terrain.computeVertexNormals()
  addTerrainTiles(T,scene,terrain,districtMaterial(T,tex,options.clock,options.noise,options.cityLight,options.twilight,lines.texture),lines.road)
  riverWater({T,scene,river,clock:options.clock,noise:options.noise,twilight:options.twilight,cityLight:options.cityLight})
  layBallast({scene,elevation,noise:options.noise,cityLight:options.cityLight,twilight:options.twilight})

  stage('terrain mesh')
  await pause()
  // A non-playable headland beyond the map keeps the high plateau from ending
  // in a straight vertical cut below the outer arcade.
  const outer = headland({scene,elevation,noise:options.noise,cityLight:options.cityLight,twilight:options.twilight})
  // Loose woodland and rock cross the map edge and hide the change of mesh.
  let wild = 2089
  const chance = () => (wild = wild * 16807 % 2147483647) / 2147483647
  for (const [i,station] of outer.stations.entries()) {
    const [x,z] = station
    if (i%2 && elevation(x,z)>.4) {
      const [u,y,v]=outer.at(station,.9+chance()*.09), r=.9+chance()*chance()*2.2
      kit.rock(u,Math.max(-1.7,Math.min(y,-.6)),v,r,.7+chance()*.7,chance()*6)
    }
    if (chance()<.3 || Math.sin(x*.05+z*.071)<-.75) continue
    const low=elevation(x,z)<1.2, t=.03+chance()*(low ? .6 : .42), [u,y,v]=outer.at(station,t), roll=chance()
    if (roll<.16) kit.rock(u,y-.3,v,.5+chance()*.9,.6+chance()*.4,chance()*6)
    else if (roll<.5) plant(['shrub','broom','shrub','oleander'][Math.floor(chance()*4)],u,y-.1,v,.35+chance()*.3)
    else plant(chance()<.72?'oak':chance()<.6?'cypress':'cherry',u,y-.25,v,.55+chance()*.55)
  }
  // Boulders and buttresses close the two ends of the headland at the water.
  const rim=elevation(239,57.5)
  for (const [x,z,r,h] of [[-239.8,201.4,1.1,.4],[-241.3,200.8,1.3,.7],[-243,200.4,1.2,.4],[-244.4,199.6,1,.1],[-239,202.6,.7,-.4],[-242.2,202,.6,-.5],
    [239.3,60.2,1.7,rim-.6],[241.2,59.9,1.5,rim-1.6],[243,59.7,1.7,rim-3.4],[245,59.2,1.8,rim*.55],[247,58.6,1.7,rim*.36],[248.8,57.8,1.6,rim*.2],
    [240.4,62,1,.9],[243.9,61.4,1.2,.7],[246.6,60.8,.9,.4]])
    kit.rock(x,-1.35,z,r,(h+1.45)/r,(x*7+z*3)%6)
  // Close exposed sides of elevated coastlines, including the cut edges of
  // the planning area. Short segments follow the same heights as the surface.
  const sides = [], rims = []
  const sandy = (x, z) => clamp(2.5*Math.max(beachAt(x,z),beachAt(x-2,z),beachAt(x+2,z),beachAt(x,z-2),beachAt(x,z+2))-.35), tideline = []
  const edge = (x, z, u, v) => {
    // The old harbour has its own quays.
    if (!(x>-66 && x<77 && z>-56 && z<56)) tideline.push([x,z,u,v])
    const a = [x,elevation(x,z)+.02,z], b = [u,elevation(u,v)+.02,v]
    const c = [u,-1.6,v], d = [x,-1.6,z]
    sides.push(...a,...b,...c,...a,...c,...d)
    // Depth below the rim, and the height of the whole face.
    for (const p of [a,b,c,a,c,d]) rims.push((p===c ? b[1] : a[1])-p[1]+(p===b ? b[1]-a[1] : 0),Math.max(a[1],b[1])+.9)
  }
  const land = (u,v) => u>=0 && v>=0 && u<size && v<size && pixels[(v*size+u)*4+3] > 128
  const soft = (u,v) => {
    const [west,east] = framed(v)
    return shoreline(u<0 && west ? 0 : u>=size && east ? size-1 : u, Math.max(0,v))
  }
  const shoreline = (u,v) => u<0 || v<0 || u>=size || v>=size ? 0 : coast[v*size+u]
  for (let v=-3; v<size; v+=3) for (let u=-3; u<size; u+=3) {
    const corners = [soft(u,v),soft(u+3,v),soft(u+3,v+3),soft(u,v+3)], cuts = []
    if (corners.every(a=>a>127) || corners.every(a=>a<=127)) continue
    for (let k=0;k<4;k++) {
      const a = corners[k], b = corners[(k+1)%4]
      if (a>127 === b>127) continue
      const t = (127.5-a)/(b-a)
      cuts.push([[t,0],[1,t],[1-t,1],[0,1-t]][k].map((w,j)=>((j ? v : u)+.5+3*w)/4-(j ? 220 : 240)))
    }
    for (let k=0;k+1<cuts.length;k+=2) edge(...cuts[k],...cuts[k+1])
  }
  scene.add(seaWall({position:sides,rim:rims,noise:options.noise,twilight:options.twilight,cityLight:options.cityLight}))
  laySurf({scene,line:tideline,sandy,elevation,clock:options.clock,noise:options.noise,twilight:options.twilight,cityLight:options.cityLight,
    land:(x,z)=>soft((x+240)*4|0,(z+220)*4|0)>127})

  function free(x, z) {
    if (crossing(x,z) !== null) return true
    if (railBlocked(x,z) || landmarks.blocked(x,z)) return false
    if (x > 100 && z < -50 && valleyBlocked(x, z)) return false
    if (x < -240 || x >= 240 || z < -220 || z >= 260) return false
    return !!mask[Math.floor((z + 220) * 4) * size + Math.floor((x + 240) * 4)]
  }
  function reserved(x,z,r) {
    return (Math.abs(x)<3.4+r && z>-66-r && z<-47+r) || railLot(x,z,r) || landmarkLot(x,z,r) || crossing(x,z,r) !== null ||
      (x>150-r && x<168+r && z>186-r) || Math.hypot(x-116,z-218)<14+r ||
      (Math.abs(x+14)<7+r && z>157-r && z<174+r) ||
      (Math.abs(x-122)<6+r && Math.abs(z+75)<5+r)
  }
  // Back the old retaining walls and close the open sides of the landings.
  options.batch.box(0xc7b89c, 0, 6.5, -49.55, 122, 17.34, 9.9)
  // Carry the two upper terraces out to the hillside. The old rows stopped
  // short of it and left open water between the houses and the retaining wall.
  for (const s of [-1,1]) {
    for (const [inner,z,depth,top] of [[53.9,-39.4,11.2,10.36],[46.9,-28.35,11.1,5.16]]) {
      const width=61-inner, x=s*(61+inner)/2
      options.batch.box(0xcab496,x,(top-3)/2,z,width,top+3,depth)
      options.batch.box(0xf3dfbe,x,top-.08,z,width,.2,depth)
    }
    plant('cypress',s*58.6,10.4,-41.5,.95)
    plant('cherry',s*57.4,10.4,-37.2,.8)
    // A stepped parapet makes the grade change read as the town wall.
    const wallX=s*61.05, gates=[]
    for(let z=-53;z<-18;z+=2) {
      if(s<0 && z>-30.5 && z<-20.5) continue
      const top=elevation(wallX,z-1)+.72
      options.batch.box(0xcab496,wallX,top/2-1.5,z,.62,top+3,2)
      options.batch.box(0xf3dfbe,wallX,top+.05,z,.82,.16,2.04)
      // A lane that meets the wall ends at a garden gate, not a blank face.
      const lane=q=>streetAt(s*62.2,q)
      if(lane(z) && !(lane(z-2) && lane(z+2)) && !gates.some(q=>Math.abs(q-z)<7)) {
        gates.push(z)
        const x=wallX+s*.36, foot=elevation(s*61.8,z)
        for(const side of [-1,1]) {
          options.batch.box(0xcab496,x,foot+.95,z+side*.86,.5,3.1,.42)
          options.batch.box(0xf3dfbe,x,foot+2.56,z+side*.86,.64,.16,.56)
        }
        options.batch.box(0xf3dfbe,x,foot+2.36,z,.46,.3,1.5)
        options.batch.box(0x1b6470,x,foot+1.02,z,.16,2.4,1.34)
        for(const h of [.42,1.82]) options.batch.box(0x243f51,x+s*.1,foot+h,z,.04,.09,1.26)
        options.batch.box(0xe2a448,x+s*.12,foot+1.1,z+.46,.07,.18,.07)
      }
      for(let j=(z+219)*4;j<(z+221)*4;j++) for(let i=-3;i<3;i++)
        mask[j*size+Math.round((wallX+240)*4)+i]=0
    }
  }
  // The rear citrus house stands on a plinth set into the orchard slope.
  for(let j=(220-29.5)*4;j<(220-21.25)*4;j++)
    mask.fill(0,j*size+(240-64.25)*4,j*size+(240-60.5)*4)
  options.batch.box(0xd9c39f, -63.5, 3.1, -14.8, 3, 9.08, 1.95)
  function streetAt(x, z) {
    if (x < -240 || x >= 240 || z < -220 || z >= 260) return false
    return streets[Math.floor((z+220)*4)*size+Math.floor((x+240)*4)]
  }
  function shade(x,z,w,d,angle) {
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    ctx.translate(x,z)
    ctx.rotate(angle)
    // Many faint layers, so the shadow fades out without a visible edge.
    ctx.fillStyle = 'rgba(61,43,44,.04)'
    for (let r=.1;r<2.2;r+=.21) {
      ctx.beginPath()
      ctx.roundRect(-w/2-r,-d/2-r,w+2*r,d+2*r,r)
      ctx.fill()
    }
    ctx.restore()
  }
  const stops = [
      ['山城出口', -2.4, -46], ['千階山城', -4, -98, 2.71, .03], ['檸香田園', -152, -140, .62, .26],
      ['霧泉山谷', 159, -84, -1.83, -.13], ['漁人港', -174.6, 11.4, -2.42, .02], ['白岩東岬', 167, 10, 2.95, .19],
      ['月牙海灣', -202, 124, -1.28, .025], ['南岸群島', -14, 92.5], ['白貓島', 136, 145, -.99, .26],
      ...stations,
      ['水車磨坊', 137, -70, 1.24, 0.14], ['翡翠瀑布', 142.4, -159, -0.49, 0.17], ['霧泉里', ...springView],
      ...landmarkStops,
      ['潮汐眺台',64,37,0,-.12], ['三環燈塔',126.9,213,1.998,.34],
      ['水上別墅',-14,177,0,.02], ['巨魚釣場',-114,73,-.72,0],
      ['白貓橋',82,122,-2.25,.02], ['月牙橋',-136,180,1.78,.02],
    ]
  stage('cliffs')
  await pause()
  seed=4107
  dressSquares(ctx)
  const layout={saved,capture,crops,pixels,lines,regrade,
    compose:options.compose && (tools=>options.compose({...tools,ground,streetStart,crops})),
    seed:()=>seed,resume:value=>{seed=value}}
  const stats=layStreets({kit,ctx,boxes,random,free,streetAt,reserved,elevation,
    mask,streets,size,shade,batch:options.batch,stops,
    layout})
  stage('street buildings')
  await pause()
  stats.yards=plantYards({kit,batch:options.batch,plant,parcels:layout.parcels,
    free,streetAt,reserved,elevation,mask,size,stops,shade})
  let planted = () => false
  function tree(kind,x,z,scale) {
    if (planted(x,z)) return
    if (crops[Math.floor((z+220)*4)*size+Math.floor((x+240)*4)]===4) return
    if (x > 100 && z < -50) {
      if (pools.some(([a,b,r]) => Math.hypot(x-a,z-b) < r+3)) return
      if (Math.abs(x-120)<9 && Math.abs(z+75)<10) return
      if (Math.abs(x-154)<11 && Math.abs(z+178)<6) return
    }
    if (stops.some(([,a,b])=>Math.hypot(a-x,b-z)<1.3) || !free(x,z) || streetAt(x,z) || reserved(x,z,2.4*scale)) return
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      if (!free(x+dx,z+dz) || streetAt(x+dx,z+dz)) return
    }
    plant(kind,x,elevation(x,z)-.12,z,scale)
    shade(x,z,scale,scale,0)
    const u = Math.floor((x+240)*4), v = Math.floor((z+220)*4)
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) mask[(v+i)*size+u+j]=0
  }
  for (const [x,z,scale] of trees) {
    const kind = x > 75 && z < -60 ? 'oak' : random() < .4 ? 'cypress' : 'cherry'
    tree(kind,x,z,.78*scale)
  }
  const lawn=(x,z)=>{
    const k=Math.floor((z+220)*4)*size+Math.floor((x+240)*4)
    if (!mask[k] || streets[k] || crops[k] || pixels[4*k+1]<pixels[4*k]+12 || lines.road(x,z)<1.3 || lines.water(x,z)<2.2 || lines.court(x,z)<.7) return false
    return !(x>-67 && x<(z<-15 ? 64 : 78) && z>-56 && z<56) && !(x>-90 && x<-60 && z>-19 && z<-11) && !(x>-40 && x<59 && z>60 && z<102) && Math.abs(x)<232 && z>-212 && free(x,z) && !reserved(x,z,1.6)
  }
  const quarters=dressQuarters({scene,clock:options.clock,cityLight:options.cityLight,twilight:options.twilight,kit,batch:options.batch,lawn,streetAt,elevation,mask,size,shade,
    sand:(x,z)=>crops[Math.floor((z+220)*4)*size+Math.floor((x+240)*4)]===4 && free(x,z) && !streetAt(x,z) && !reserved(x,z,.8) && elevation(x,z)>-.45,
    lake:(x,z,margin=1)=>z>-181 && lakeDepth(x,z)>margin})
  stats.quarters=quarters.stats
  const commons=dressCommons({kit,batch:options.batch,plant,free,streetAt,elevation,mask,size,stops,shade,
    lawn:(x,z)=>lawn(x,z) && !quarters.planted(x,z)})
  stats.commons=commons.stats
  planted=(x,z)=>commons.planted(x,z) || quarters.planted(x,z)
  const {lavender}=landscape({kit,batch:options.batch,crops,size,pixels,tree,free,mask,
    random,elevation,streetAt,reserved,stops,shade,stats})
  addCourts({kit,batch:options.batch,free,streetAt,elevation,reserved,crops,size,ctx,mask,stops,shade,stats,pixels})
  const plots=new Map(), plot=(x,z)=>Math.floor(x/8)*512+Math.floor(z/8)
  for (const lot of layout.parcels) {
    const r=Math.hypot(lot.w,lot.d)/2+5
    for (let x=Math.floor((lot.x-r)/8);x<=(lot.x+r)/8;x++) for (let z=Math.floor((lot.z-r)/8);z<=(lot.z+r)/8;z++) {
      if (!plots.has(x*512+z)) plots.set(x*512+z,[])
      plots.get(x*512+z).push(lot)
    }
  }
  const nearHouse=(x,z,r)=>!!plots.get(plot(x,z))?.some(lot=>{
    const dx=x-lot.x, dz=z-lot.z, c=Math.cos(lot.a), s=Math.sin(lot.a)
    return Math.abs(dx*c-dz*s)<lot.w/2+r && Math.abs(dx*s+dz*c)<lot.d/2+r
  })
  const tracks=saved?.tracks ?? []
  if (capture) capture.tracks=tracks
  const roadside=dressRoads({tracks,kit,plant,batch:options.batch,ground,streetStart,lines,free,streetAt,reserved,elevation,nearHouse,mask,size,stops,crops})
  Object.assign(stats,roadside)
  Object.assign(stats,dressIslands({kit,batch:options.batch,free,streetAt,reserved,elevation,nearHouse,mask,size,shade}))
  stats.bankRocks=dressBanks({kit,batch:options.batch,river,elevation,plant,
    clear:(x,z,r)=>crossing(x,z,r+.4)===null && lines.road(x,z)>r && !reserved(x,z,r) && !nearHouse(x,z,r+.3)})
  stats.thickets=dressLawns({tree,plant,mask,batch:options.batch,pixels,crops,free,streetAt,reserved,elevation,size,stops})
  stats.fieldWalls=wallFields({kit,batch:options.batch,obj:options.batch.obj,elevation,mask,size,open(x,z,north) {
    const k=Math.floor((z+220)*4)*size+Math.floor((x+240)*4)
    return z>north && free(x,z) && !streetAt(x,z) && !crops[k] && pixels[4*k+1]>pixels[4*k]+12 &&
      lines.road(x,z)>2.4 && lines.water(x,z)>3 && lines.court(x,z)>1 && !nearHouse(x,z,2.4) && !reserved(x,z,2) && !planted(x,z)
  }})
  dressStations({batch:options.batch,plant,platforms,railAt,elevation,open:(x,z)=>!streetAt(x,z) && lines.road(x,z)>.5 && !nearHouse(x,z,.8)})
  stats.slopes=dressSlopes({kit,plant,batch:options.batch,elevation,open(x,z) {
    const k=Math.floor((z+220)*4)*size+Math.floor((x+240)*4), road=lines.road(x,z)
    return road>1 && road<11 && free(x,z) && !streetAt(x,z) && !crops[k] && pixels[4*k+1]>pixels[4*k]+12 &&
      lines.water(x,z)>1.5 && lines.court(x,z)>.9 && !nearHouse(x,z,1.1) && railDistance(x,z,3.4)>=3.4 && !landmarkLot(x,z,1.2) && !planted(x,z)
  }})
  // The outer shore scatter skips the harbour to protect its piers.
  // Trace the actual exposed raster here, including the tips of the coves.
  function inletBank(x0,x1,z0,z1,dir) {
    for(let z=z0;z<z1;z+=.85+random()*.75) {
      const v=Math.floor((z+220)*4)
      for(let x=x0;dir*(x1-x)>0;x+=dir*.25) {
        const u=(x+240)*4
        if(!land(u,v) || land(u+dir,v)) continue
        const r=.72+random()*random()*1.05
        const h=elevation(x,z)
        const X=x+dir*r*.69
        if(streetAt(x,z) || reserved(X,z,r)) break
        kit.rock(X,-1.35,z,r,(h+1.45+random()*.45)/r,random()*Math.PI)
        // Loose scree at the waterline gives the bank a human scale.
        for(let n=0;n<2;n++) {
          const small=.2+random()*.34
          kit.rock(X-dir*(r*.8+random()*.9),-.22,z+(random()-.5)*1.5,small,.8+random()*.4,random()*Math.PI)
        }
        for(let i=-Math.ceil(r*4);i<=r*4;i++) for(let j=-Math.ceil(r*4);j<=r*4;j++)
          if(i*i+j*j<16*r*r) mask[(v+j)*size+Math.floor((X+240)*4)+i]=0
        break
      }
    }
  }
  inletBank(-74,-54,-11,42,1)
  inletBank(81,60,-9,14,-1)
  inletBank(80,71,23,27,-1)
  inletBank(80,71,33,40,-1)
  // The causeway from the harbour square crosses open water behind a parapet.
  for (const z of [28.3,31.55]) {
    const deck=elevation(77,29.9)
    options.batch.box(0xcab496,76.7,deck+.24,z,7,.86,.34)
    options.batch.box(0xf3dfbe,76.7,deck+.71,z,7.1,.13,.48)
    for (const x of [73.1,80.3]) {
      options.batch.box(0xcab496,x,deck+.38,z,.56,1.24,.56)
      options.batch.box(0xf3dfbe,x,deck+1.05,z,.7,.14,.7)
      options.batch.ball(0xf3dfbe,x,deck+1.27,z,.2,.2,.2)
    }
    for (let j=Math.floor((z+219.72)*4);j<(z+220.28)*4;j++) for (let i=Math.floor(312.8*4);i<320.6*4;i++) mask[j*size+i]=0
  }
  // The east road meets the back of the first bluff. A garden wall with a bench
  // ends it there, square to the paving.
  {
    const X=73.6, Z=-13.7, turn=1.731, y=elevation(X+.8,Z), {batch}=options
    const at=(u,w) => [X+u*Math.cos(turn)+w*Math.sin(turn),Z-u*Math.sin(turn)+w*Math.cos(turn)]
    const bar=(tint,u,h,w,...size) => { const [x,z]=at(u,w); batch.box(tint,x,y+h,z,...size,0,turn) }
    bar(0xcab496,0,.55,0,7.6,2.7,.62)
    bar(0xb7a184,0,.12,.06,7.7,.36,.7)
    bar(0xf3dfbe,0,1.96,0,7.8,.15,.84)
    for (const s of [-1,1]) {
      bar(0xcab496,s*3.95,.7,0,.86,3,.86)
      bar(0xf3dfbe,s*3.95,2.26,0,1.04,.16,1.04)
      const [x,z]=at(s*3.95,0)
      batch.ball(0xf3dfbe,x,y+2.6,z,.32,.32,.32)
      const [p,q]=at(s*2.5,1.05), foot=elevation(p,q)
      batch.box(0xc2673f,p,foot+.2,q,1.25,.9,.72,0,turn)
      batch.leaf(0x4f7f3c,p,foot+.8,q,.62,.36,.62)
      batch.cluster(s>0?'lemon':'pink',p,foot+.95,q,1.3,1,turn,0,-.5)
      plant('shrub',...((c,d)=>[c,elevation(c,d)-.1,d])(...at(s*1.7,-1.5)),.62)
    }
    // The paving falls across the bench, so its seat is level and its legs are not.
    const seat=Math.max(elevation(...at(-.9,.8)),elevation(...at(.9,.8)))-y
    for (const s of [-.75,.75]) { bar(0x3d4a4f,s,seat-.05,.75,.09,1,.42); bar(0x3d4a4f,s,seat+.68,.55,.08,.6,.07) }
    for (const w of [.62,.78,.94]) bar(0xb98a5c,0,seat+.47,w,1.8,.05,.13)
    for (const h of [.68,.86]) bar(0xb98a5c,0,seat+h,.52,1.8,.13,.045)
    for (let u=-4.4;u<=4.4;u+=.2) for (let w=-.6;w<1.5;w+=.2) {
      const [x,z]=at(u,w)
      mask[Math.floor((z+220)*4)*size+Math.floor((x+240)*4)]=0
    }
  }
  // A long planter fronts the ribs of the old suspension bridge, where they
  // dip into the lane that passes its south side.
  for (let i=0;i<7;i++) {
    const X=-20.1+i*2.02, Z=95.42, foot=elevation(X,Z), {batch}=options
    batch.box(0xcab496,X,foot+.2,Z,2.02,1.3,.78)
    batch.box(0xf3dfbe,X,foot+.88,Z,2.04,.12,.92)
    batch.box(0x5b4634,X,foot+.9,Z,1.9,.1,.62)
    for (const s of [-.68,0,.68]) plant('shrub',X+s,foot+.86,Z-.02,.3)
    for (const s of [-.34,.34]) batch.cluster(i%2?'lemon':'pink',X+s,foot+1.18,Z+.26,.8,.7,0,s,-.7)
    for (let u=-1.05;u<1.06;u+=.2) for (let w=-.6;w<.62;w+=.2) mask[Math.floor((Z+w+220)*4)*size+Math.floor((X+u+240)*4)]=0
  }
  stats.cliffWalk=cliffWalk({batch:options.batch,kit,plant,elevation,water:lines.water,free,streetAt,mask,size})
  // The first bluffs are hollow shells. Close the ground wherever one covers it,
  // so a lane that meets their foot cannot lead inside.
  // Visitors may wet their feet in the lake, but not wade in to the waist.
  for (let j=20*4;j<104*4;j++) for (let i=335*4;i<445*4;i++) {
    const x=(i+.5)/4-240, z=(j+.5)/4-220
    if (mask[j*size+i] && lakeDepth(x,z)>-1 && elevation(x,z)<lakeLevel-.35) mask[j*size+i]=0
  }
  for (const {x,z} of quarters.stages) for (let j=Math.floor((z+206)*4);j<(z+234)*4;j++) for (let i=Math.floor((x+226)*4);i<(x+254)*4;i++)
    if (quarters.stageAt((i+.5)/4-240,(j+.5)/4-220,.22)!==null) mask[j*size+i]=1
  stats.bluffCells=0
  for (const [x,y,z,r,h,d] of kit.hills) {
    for (let v=Math.floor((z-1.2*d+220)*4);v<(z+1.2*d+220)*4;v++) for (let u=Math.floor((x-1.2*r+240)*4);u<(x+1.2*r+240)*4;u++) {
      const k=v*size+u
      if (u<0 || v<0 || u>=size || v>=size || !mask[k]) continue
      const X=(u+.5)/4-240, Z=(v+.5)/4-220, f=Math.max(0,Math.min(1,(elevation(X,Z)+.3-y)/h)), a=Math.atan2((Z-z)/d,(X-x)/r)
      const crag=.11*Math.sin(4*a+x*.67)+.052*Math.sin(9*a+z*.26)+.045*Math.cos(13*a+7.7*f)
      if (f<1 && Math.hypot((X-x)/r,(Z-z)/d)<(1-.49*f*f-.09*f**6)*(1+crag)) { mask[k]=0; stats.bluffCells++ }
    }
  }
  kit.flush()
  const meadow = options.cityLight && plantMeadow()
  const tendLavender = options.cityLight && lavenderField({scene,plants:lavender,cityLight:options.cityLight,twilight:options.twilight})
  // Most butterflies work the lavender; a few visit the springs and the landmark gardens.
  if (options.cityLight) droplets(scene,kit.jets,options.twilight,14)
  if (options.cityLight) butterflies({scene,twilight:options.twilight,patches:[
    ...lavender.filter((_,i)=>i%23===5).map(([x,y,z])=>[x,y+.35,z]),
    ...stops.flatMap(([,x,z],i)=>[[x+4,z+3],[x-3,z-5]].filter(([u,v])=>i%2===0 && free(u,v)).map(([u,v])=>[u,elevation(u,v)+.4,v])),
  ]})
  function plantMeadow() {
    const linear = v => ((v/255+.055)/1.055)**2.4
    const at = (x,z) => Math.floor((z+220)*4)*size+Math.floor((x+240)*4)
    const height = (x,z) => {
      const verge=Math.abs(x)>240 || z<-220 ? outer.verge(x,z) : null
      if (verge) return verge.y
      const u=Math.min(479.99,Math.max(0,x+240)), v=Math.min(479.99,Math.max(0,z+220)), i=Math.floor(u), j=Math.floor(v), k=j*481+i
      const a=pos.getY(k), b=pos.getY(k+1), c=pos.getY(k+481), d=pos.getY(k+482), s=u-i, t=v-j
      return s+t<1 ? a+(b-a)*s+(c-a)*t : d+(c-d)*(1-s)+(b-d)*(1-t)
    }
    return createMeadow({scene,cityLight:options.cityLight,twilight:options.twilight,
      // Zero where nothing grows, and lower blades beside paving.
      lawn(x,z) {
        // The meadow thins out over the headland instead of stopping at its seam.
        if (Math.abs(x)>239.5 || z<-219.5) {
          const X=clamp((x+239.4)/478.8)*478.8-239.4, Z=Math.max(-219.4,z), verge=Math.abs(x)>240 || z<-220 ? outer.verge(x,z) : {share:1}
          if (!verge || Z>259 || !mask[at(X,Z)] && coast[at(X,Z)]<250) return 0
          return elevation(X,Z)>.4 && lines.road(X,Z)>1 && lines.court(X,Z)>.6 ? .85*verge.share : 0
        }
        if (x<-239.5 || x>239.5 || z<-219.5 || z>259 || pools.some(([a,b,r]) => Math.hypot(x-a,z-b)<r+1.1)) return 0
        const k=at(x,z), road=lines.road(x,z), court=lines.court(x,z)
        // paving.js turns the steep part of a court into turf.
        if (court<.75 && road>.45 && mask[k] && coast[k]>250 && !crops[k] && lines.water(x,z)>.8 &&
          Math.hypot(height(x+.6,z)-height(x-.6,z),height(x,z+.6)-height(x,z-.6))>.7) return .75
        if (crops[k] && crops[k]!==3 && crops[k]!==2 || !mask[k] || coast[k]<250 || pixels[4*k+1]<pixels[4*k]+12 || pixels[4*k+1]<pixels[4*k+2]) return 0
        if (road<.32 || court<.28 || lines.water(x,z)<.7 || streets[k] || railLot(x,z,0) || landmarkLot(x,z,0) || crossing(x,z,0)!==null) return 0
        // Sheep keep the grass under the lemon trees and vines short.
        return clamp(.45+.4*Math.min(road,court))*(crops[k] ? crops[k]===2 ? .5 : .72 : 1)
      },
      height,
      tone(x,z,colour) {
        const k=4*at(clamp((x+239.4)/478.8)*478.8-239.4,Math.max(-219.4,z))
        if (pixels[k+1]<pixels[k]+12) return colour.setRGB(.175,.285,.145)
        const [r,g,b]=[.81,.88,.88].map((f,i)=>f*linear(pixels[k+i])), grey=.213*r+.715*g+.072*b
        return colour.setRGB(...[r,g,b].map(v=>.8*(v+(grey-v)*.28)))
      }})
  }
  stage('landscape')
  return {
    free,
    details: meadow ? meadow.meshes : [],
    animate(t,camera) {
      landmarks.animate(t)
      if (!camera) return
      meadow?.update(camera)
      tendLavender?.(camera)
    },
    texture: tex,
    height(x,z) {
      const deck=crossing(x,z)
      if (deck!==null) return deck
      const stage=quarters.stageAt(x,z)
      if (stage!==null) return stage
      if (x < -240 || x>=240 || z < -220 || z>=260 ||
          !pixels[4*(Math.floor((z+220)*4)*size+Math.floor((x+240)*4))+3]) return 0
      return landmarks.ground(x,z) ?? railWalkY(x,z,elevation(x,z))
    },
    stops, stats,
  }
}
