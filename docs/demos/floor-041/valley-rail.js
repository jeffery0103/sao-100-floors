import { lampGlass } from './assets/materials/palette.js'
import {station as paintStation} from './assets/signage.js'
import { bridge, crossings, platforms, railAt, railLength, stations, tunnels } from './rail.js'

// An out-and-back service. Integrate the velocity profile in metres so
// each car can follow the curves and grade independently of the others.
const speed = 7.2, ramp = 2.8, dwell = 7
let period = 0
const runs = [0, 1, 2, 3, 2, 1].map(i => platforms[i]).map((a, i, route) => {
  const b = route[(i+1) % route.length]
  const duration = Math.abs(b-a)/speed + ramp
  period += dwell + duration
  return { a, b, duration }
})
function trainAt(time) {
  let t = time % period
  for (const { a, b, duration } of runs) {
    t -= dwell
    if (t <= 0) return a
    const v = Math.sign(b-a) * speed
    if (t < ramp) return a + v * t*t / (2*ramp)
    if (t < duration-ramp) return a + v * (t-ramp/2)
    if (t < duration) return b - v * (duration-t)**2 / (2*ramp)
    t -= duration
  }
  return platforms[0]
}

export function valleyRail({ T, scene, panel, bake, cars, exhibit, form }) {
  const navy = 0x243949, steel = 0x395363, brass = 0xd5a45a, lamp = lampGlass(0xffd685)
  const stone = 0xd7b48a, cream = 0xffe3b3, shade = 0x132b3b, copper = 0x408188
  const V = T.Vector3
  // Local coordinates for the straight structures: along the track,
  // across the track towards the platform, then above the ballast.
  function frame(s) {
    const { x, y, z, dx, dz } = railAt(s)
    return (u,d,h) => new V(x + u*dx - d*dz, y+h, z + u*dz + d*dx)
  }
  function point(s,d,h) {
    return frame(s)(0,d,h)
  }
  function prism(a,b,color,caps=true) {
    for (let j=0; j<4; j++) {
      const k = (j+1)%4
      panel(a[j],a[k],b[k],b[j],color,[0.72,0.95,1,0.95][j])
    }
    if (caps) {
      panel(...a,color)
      panel(...b,color)
    }
  }
  function block(p,u,d,h,w,l,height,color) {
    const end = x => [p(x,d-l/2,h-height/2), p(x,d+l/2,h-height/2),
      p(x,d+l/2,h+height/2), p(x,d-l/2,h+height/2)]
    prism(end(u-w/2),end(u+w/2),color)
  }
  function beam(a,b,width,color) {
    const axis = b.clone().sub(a).normalize()
    const side = new V(0,1,0).cross(axis).normalize().multiplyScalar(width/2)
    const up = axis.cross(side)
    const section = center => [center.clone().sub(side).sub(up),center.clone().add(side).sub(up),
      center.clone().add(side).add(up),center.clone().sub(side).add(up)]
    prism(section(a),section(b),color,false)
  }
  function lantern(p,u,d,h) {
    block(p,u,d,h,.23,.23,.34,lamp)
    for (const side of [-1,1]) {
      block(p,u,d,h+side*.2,.32,.32,.07,navy)
      block(p,u,d,h+side*.245,.24,.24,.04,brass)
    }
  }
  function buffer(s) {
    const p = frame(s)
    for (const k of [-1,1]) {
      block(p,0,k*.82,.52,.28,.16,.93,steel)
      block(p,0,k*.82,1.04,.19,.3,.28,cream)
    }
    block(p,0,0,1.04,.17,2.19,.26,0xb34629)
    lantern(p,0,0,1.41)
  }
  function track(from,to) {
    const spacing = .74
    for (let s=from; s<to; s+=spacing) {
      const next = Math.min(to,s+spacing)
      const mid = (s+next)/2
      const p = frame(mid)
      const onBridge = mid >= bridge[0] && mid <= bridge[1]
      const crossing = crossings.some(([u,w]) => Math.abs(mid-u)<w+.16)
      if (!onBridge) {
        const ballast = t => [point(t,-1.55,-.15),point(t,1.55,-.15),
          point(t,1.25,.072),point(t,-1.25,.072)]
        prism(ballast(s),ballast(next),0x887663,false)
      }
      // A pair of continuous steel rail heads, individual oak sleepers,
      // a central rack on the western climb and flush level crossings.
      for (const side of [-1,1]) {
        const d = side*.814
        beam(point(s,d,.169),point(next,d,.169),.097,0x83837b)
        if (!crossing) block(p,0,d,.136,.15,.27,.049,navy)
      }
      if (!crossing) {
        block(p,0,0,.095,.195,2.26,.083,0x644434)
        if (mid > 15 && mid < platforms[1]-8) {
          beam(point(s,0,.129),point(next,0,.129),.105,steel)
          for (const k of [-1,1]) block(p,k*.145,0,.171+k*.033,.11,.23,.079,brass)
        }
      }
    }
    bake().name = 'Valley line · permanent way'
  }
  // Preserve the real track grade and the station's site-specific trim.
  if (exhibit === 'station') {
    const s=platforms[form]
    track(s-7,s+7)
    return station(s,form)
  }
  if (exhibit === 'tunnel') {
    track(tunnels[0][0]-8,tunnels[0][0]+1)
    return portal(tunnels[0][0],1)
  }
  if (exhibit === 'viaduct') {
    track(...bridge)
    return viaduct()
  }
  // There is no reason to draw sleepers beneath solid mountains.
  for (const [a,b] of [[0,tunnels[0][0]+1],[tunnels[0][1]-1,tunnels[1][0]+1],
    [tunnels[1][1]-1,railLength]]) {
    for (let start=a; start<b; start+=40) track(start,Math.min(start+40,b))
  }
  for (const [s,w] of crossings) {
    const n = Math.ceil(w*6)
    for (let i=0; i<n; i++) {
      const a = s-w+i*2*w/n, b = a+2*w/n-.009
      for (const [x,y] of [[-1.78,-.89],[-.74,.74],[.89,1.78]]) {
        const edge = t => [point(t,x,-.06),point(t,y,-.06),point(t,y,.18),point(t,x,.18)]
        prism(edge(a),edge(b),i%2 ? 0xb88958 : 0xbd946b)
      }
    }
    for (const k of [-1,1]) {
      const p = frame(s+k*(w+.45)), d = 1.91*k
      block(p,0,d,.8,.105,.1,1.6,navy)
      for (const side of [-1,1]) beam(p(-.4,d,1.45+.28*side),p(.4,d,1.45-.28*side),.101,cream)
      block(p,0,d,1.45,.17,.16,.17,0xb44024)
    }
    bake().name = 'Pedestrian crossing'
  }
  buffer(.29)
  buffer(railLength-.29)

  // Tapered stone voussoirs and a recessed, shadowed mouth at either end
  // of each pass. Stagger the stone joints up the two retaining piers.
  function portal(s,dir) {
    const p = frame(s)
    block(p,.18*dir,0,2.16,.1,5.4,4.66,0x070f19)
    block(p,.24*dir,0,4.9,2,6.24,.9,stone)
    block(p,.24*dir,0,5.42,2.21,6.6,.21,cream)
    block(p,.24*dir,0,5.59,2.18,6.46,.14,0xc09a76)
    // A low parapet guards the road and the meadow above the mouth.
    block(p,-.62*dir,0,5.95,.42,6.5,.62,stone)
    block(p,-.62*dir,0,6.32,.56,6.66,.14,cream)
    for (const k of [-1,1]) {
      block(p,.24*dir,k*2.59,3.14,2,1.07,2.85,stone)
      for (let j=0; j<5; j++)
        block(p,.2*dir,k*2.56,.04+j*.41,2.12,1.23,.4,j%2 ? 0xeac497 : stone)
      block(p,.17*dir,k*2.56,1.98,2.33,1.53,.22,cream)
      block(p,-1.06*dir,k*2.6,2.35,.29,.11,.65,steel)
      lantern(p,-1.22*dir,k*2.6,2.68)
      block(p,.4*dir,k*3.42,2.28,2.96,.87,5.03,0xc09a76)
      block(p,.4*dir,k*3.42,4.93,3.07,1,.27,cream)
    }
    for (let i=0; i<17; i++) {
      const stoneAt = t => {
        const a = t*Math.PI/17
        const v = (u,r) => p(u*dir,r*Math.cos(a),2+r*Math.sin(a))
        const key = i === 8
        const r = key ? 2.97 : 2.6, u = key ? -1.17 : -.96
        return [v(u,1.93),v(1.18,1.93),v(1.18,r),v(u,r)]
      }
      prism(stoneAt(i),stoneAt(i+.99),i === 8 ? brass : i%2 ? cream : 0xecc999)
    }
    bake().name = 'Mountain pass · masonry portal'
  }
  for (const [a,b] of tunnels) {
    portal(a,1)
    portal(b,-1)
  }

  // One clear span over the brook. The structural ribs spring from
  // abutments on the two banks; the middle of the arch is unobstructed.
  function viaduct() {
    const p = frame((bridge[0]+bridge[1])/2), half = (bridge[1]-bridge[0])/2
    block(p,0,0,-.27,half*2,3.68,.6,navy)
    for (const k of [-1,1]) {
      block(p,k*(half-2.1),0,-3.58,4.3,4.42,7.11,stone)
      for (const h of [-6.82,-5.48,-.42])
        block(p,k*(half-2.1),0,h,4.44,4.63,.24,cream)
      for (const side of [-1,1]) {
        const x = k*(half-1.25), d = side*1.82
        block(p,x,d,.94,.49,.49,1.93,steel)
        for (const h of [.18,1.7,1.98]) block(p,x,d,h,.62,.62,.13,brass)
        lantern(p,x,d,2.27)
      }
      const d = k*1.65
      for (const h of [-.44,-.09,.51,1.05])
        block(p,0,d,h,half*2,h<0 ? .55 : .09,.091,h===1.05 || h===-.09 ? brass : steel)
      for (let i=-15; i<=15; i++) {
        block(p,i,d,.56,.067,.067,.98,steel)
        if (i<15) beam(p(i,d,.15),p(i+1,d,.88),.05,steel)
      }
      const arch = x => -.86-4.97*(x/11.2)**2
      for (let i=-16; i<16; i++) {
        const x = i*.7, b = x+.7
        for (const [dh,w,c] of [[0,.37,steel],[-.225,.097,brass],[.24,.087,copper]])
          beam(p(x,d,arch(x)+dh),p(b,d,arch(b)+dh),w,c)
        if (i%2 || Math.abs(i)<3) continue
        block(p,x,d,(arch(x)-.47)/2,.14,.16,-arch(x)-.47,navy)
        beam(p(x,d,arch(x)),p(x-1.4*Math.sign(i),d,-.47),.09,brass)
      }
    }
    bake().name = '霧溪拱橋'
  }
  viaduct()

  function station(s,index) {
    const p = frame(s)
    const accent = [0x336b83,0x69925b,0x974e38,0x468785][index]
    block(p,0,2.64,.095,14,2.72,.44,stone)
    block(p,0,4.25,.045,14,.52,.25,cream)
    for (let j=0; j<14; j++) block(p,j-6.5,2.64,.29,.994,2.72,.099,cream)
    block(p,0,1.43,.342,13.98,.094,.009,brass)
    block(p,0,-2.37,.12,13.55,1.94,.49,stone)
    block(p,0,-2.37,.387,13.63,2.04,.13,cream)
    for (const side of [-1,1]) {
      // Twin pitched copper awnings join above the train. Narrow glazing
      // strips over the rail keep the roof light from the platform below.
      const edge = side===1 ? 4.23 : 2.85
      const roof = d => 4.88-.31*d
      const r = (u,d) => p(u,d*side,roof(d))
      for (const [a,b,c] of [[0,.39,copper],[.39,1.06,0x8abfc6],[1.06,edge,accent]])
        for(let bay=0;bay<20;bay++){
          const u=-6.4+.64*bay
          const sag=.012+.019*Math.abs(Math.sin(bay*17+index+side))
          const mid=d=>p(u+.32,d*side,roof(d)-sag)
          panel(r(u,a),mid(a),mid(b),r(u,b),c,.97+.03*Math.sin(bay*7))
          panel(mid(a),r(u+.64,a),r(u+.64,b),mid(b),c)
        }
      for (let j=-10;j<=10;j++) beam(r(.64*j,0),r(.64*j,edge),.056,j%5 ? copper : brass)
      block(p,0,side*edge,roof(edge)-.07,12.87,.12,.21,navy)
      block(p,0,side*edge,roof(edge)-.012,12.89,.138,.045,brass)
      const d = side*1.78
      for (const u of [-4.5,-1.5,1.5,4.5]) {
        block(p,u,d,2.38,.127,.127,3.95,steel)
        block(p,u,d,.68,.22,.22,.63,navy)
        for (const h of [.47,.94,3.36,4.24]) block(p,u,d,h,.245,.245,.077,brass)
        for (const k of [-1,1]) beam(p(u,d,3.38),p(u+k*.89,d,4.19),.089,navy)
        beam(p(u,d,3.4),r(u,edge-.26),.105,steel)
        beam(p(u,d,3.72),r(u,0),.093,steel)
        if (side===1) {
          block(p,u,3.02,3.6,.043,.043,.61,navy)
          lantern(p,u,3.02,3.16)
        }
      }
      block(p,0,d,4.22,12.76,.123,.137,navy)
      const x = 4.5*side
      for (const k of [-1,1]) {
        block(p,x+k,3.81,.65,.08,.13,.62,navy)
        block(p,x+k,3.97,1.033,.08,.08,.66,steel)
      }
      for (let j=0;j<3;j++) {
        block(p,x,3.61+.134*j,.83,2.58,.124,.09,0x98623d)
        block(p,x,3.93,1.07+.125*j,2.58,.074,.115,0xae7742)
      }
      for (let j=0;j<4;j++) {
        const u = (j+.5)*1.52*side
        block(p,u,-2.85,1.53,1.53,.18,2.23,cream)
        block(p,u,-2.74,1.79,1.18,.09,1.43,shade)
        block(p,u,-2.68,1.8,.05,.06,1.51,brass)
        block(p,u,-2.68,2.13,1.24,.06,.047,brass)
        block(p,u,-2.67,.99,1.32,.32,.15,accent)
      }
    }
    block(p,0,0,4.9,13.07,.2,.19,brass)
    block(p,0,-2.86,2.97,12.28,.27,.71,accent)
    block(p,0,-2.84,3.6,12.26,.21,.73,cream)
    for (const u of [-1.11,1.11]) block(p,u,4.19,3.36,.046,.056,.4,navy)
    block(p,0,4.19,3.05,3.26,.17,.74,brass)
    // Illustrated station boards share one texture between the forecourt
    // and platform faces, with the lettering readable from either side.
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 112
    const ctx = canvas.getContext('2d')
    paintStation(ctx,index,stations[index][0])
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const sign = new T.Mesh(new T.PlaneGeometry(3.17,.68),new T.MeshBasicMaterial({map}))
    const { dx, dz } = railAt(s)
    for (const side of [1,-1]) {
      const face = side===1 ? sign : sign.clone()
      face.position.copy(p(0,4.19+side*.091,3.05))
      face.rotation.y = Math.atan2(-dz,dx)+(side===1 ? 0 : Math.PI)
      scene.add(face)
    }
    bake().name = stations[index][0]
  }
  platforms.forEach(station)

  function animate(t) {
    const distance = trainAt(t)
    cars.forEach((car,i) => {
      const s = distance+(i-1)*3.98
      const a = railAt(s-1.24), b = railAt(s+1.24)
      const x = b.x-a.x, z = b.z-a.z
      car.position.set((a.x+b.x)/2,(a.y+b.y)/2+.071,(a.z+b.z)/2)
      car.rotation.set(-Math.atan2(b.y-a.y,Math.hypot(x,z)),Math.atan2(x,z),0,'YXZ')
      car.visible = !tunnels.some(([u,v]) => s>u+2.7 && s<v-2.7)
    })
  }
  animate(0)
  return animate
}
