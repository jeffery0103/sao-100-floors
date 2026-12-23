import { lampGlass } from './assets/materials/palette.js'
import { sculptor } from './assets/architecture/sculpt.js'
import { droplets, flames } from './assets/motion.js'

// Survey coordinates in coast-plan.svg, in metres. A local +Z faces the visitor.
// Reserve room for the approach as well as the building footprint.
const sites = [
  [167, 124, 9, -1.24, sanctuary, ['白貓聖所', 155, 129, -1.18, .16], 'sanctuary', 'Whitecat sanctuary'],
  [-10, 193, 6.4, 2.98, temple, ['白鯨神殿', -9, 183, 3.04, .22], 'temple', 'Whale temple'],
  [-155, -157, 5.6, -.15, mill, ['風車丘陵', -157, -144, -.15, .32], 'windmill', 'Hilltop windmill'],
  [-4, -179, 6.8, -.07, observatory, ['月光天文台', -5, -165, -.07, .38], 'observatory', 'Moon observatory'],
  [204, 49, 8, .12, monastery, ['懸崖修道院', 205, 58, .11, .26], 'monastery', 'Clifftop monastery'],
  [162, 33, 11.4, 0, theatre, ['海上劇場', 162, 24.5, Math.PI, -.28], 'theatre', 'Seaside theatre'],
]

export const landmarkStops = sites.map(site => site[5])
export const landmarkExhibits = sites.map(([, , , , , [name], id, en]) => ({name,id,en}))

export function landmarkLot(x, z, radius = 0) {
  for (const [cx, cz, r, , , [, sx, sz]] of sites) {
    if ((x-cx)**2 + (z-cz)**2 < (r+radius)**2 ||
        (x-sx)**2 + (z-sz)**2 < (2.5+radius)**2) return true
  }
  return false
}

// Keep street grades continuous around the marble podiums. Include a buffer
// for the terrain grid so that sloped triangles never show through the steps.
export function createLandmarkTerrain(baseElevation) {
  const lots = sites.map(([x,z,r]) => [x,z,r+1,baseElevation(x,z)])
  return (x,z) => {
    for (const [cx,cz,r,h] of lots) {
      const rr = (x-cx)**2 + (z-cz)**2
      if (rr <= r*r) return h
      if (rr >= (r+10)**2) continue
      const t = (Math.sqrt(rr)-r)/10
      return h + (baseElevation(x,z)-h)*t*t*(3-2*t)
    }
    return baseElevation(x,z)
  }
}

const stone = 0xd5b790, marble = 0xfff7e4, pearl = 0xfffcf2, sand = 0xedd4ac,
  bronze = 0xac6a34, gold = 0xf0b858, teal = 0x167788, lapis = 0x204968,
  iron = 0x173849, tile = 0xc95c3c, azure = 0x69dce3, tau = Math.PI * 2

export function buildLandmarks({ T, scene, elevation, batch, twilight, exhibit, cityLight }) {
  const updates = [], lots = []
  for (const [i,site] of sites.entries()) {
    if (exhibit != null && exhibit !== i) continue
    const [cx,cz,r,bearing,build,[name]] = site
    const [x,z,a] = exhibit == null ? [cx,cz,bearing] : [0,0,0]
    const y = elevation(x,z), c = Math.cos(a), s = Math.sin(a)
    const p = (u,v,w) => [x+c*u+s*w,y+v,z-s*u+c*w]
    // The bakes sample the town's instancing buffers, so an offline build keeps
    // the plain massing. Live views carve the same parts with their ornament.
    const live = cityLight || exhibit != null
    const part = () => sculptor({T,scene,p,a,name,cityLight,twilight})
    const carve = part()
    const plain = massing(batch,p,a)
    const parts = {T,scene,twilight,name,updates,p,a,batch,part,live,...carve,...live ? {} : plain}
    // Half a dome only: a whole ball would hang over the window heads below.
    parts.dome = (col,u,v,w,rad,h) => {
      if (!live) return plain.ball(col,u,v,w,rad,h,rad)
      parts.turn(col,u,v,w,Array.from({length:29},(_,i)=>{
        const t=i*Math.PI/56
        return [rad*Math.cos(t),h*Math.sin(t)]
      }),96,0,build===observatory)
    }
    // Lamps and flames stay in the batches, which supply their halos.
    parts.flame = plain
    const floor = build(parts)
    carve.finish()
    lots.push({x,y,z,r,c,s,...floor})
  }
  function sample(x,z,collision) {
    for (const lot of lots) {
      const u=x-lot.x, w=z-lot.z
      if (Math.abs(u)>lot.r || Math.abs(w)>lot.r) continue
      const dx = lot.c*u-lot.s*w, dz = lot.s*u+lot.c*w
      if (collision) return !!lot.blocked?.(dx,dz)
      const h = lot.ground?.(dx,dz)
      if (h != null) return lot.y+h
    }
    return collision ? false : null
  }
  return {
    ground: (x,z) => sample(x,z,false),
    blocked: (x,z) => sample(x,z,true),
    animate(t) { for (const update of updates) update(t) },
  }
}

// Plain parts for the shared instancing buffers, in the frame of one site.
function massing(batch,p,a) {
  const box = (col,u,v,w,width,h,depth,roll=0,yaw=0) =>
    batch.box(col,...p(u,v,w),width,h,depth,0,a+yaw,roll)
  const cyl = (col,u,v,w,rad,h) => batch.cyl(...p(u,v,w),rad,h,col)
  const ball = (col,u,v,w,rx,ry,rz,roll=0,yaw=0) => batch.ball(col,...p(u,v,w),rx,ry,rz,0,a+yaw,roll)
  const rod = (col,r,start,end) => batch.rod(p(...start),p(...end),r,col)
  const rim = (col,u,v,w,rad,wire,vertical=false) =>
    batch.rim(...p(u,v,w),rad,wire,col,vertical ? 0 : Math.PI/2,vertical ? a : 0)
  const cone = (col,u,v,w,rad,h) => batch.obj(batch.cone,col,...p(u,v,w),rad,h,rad,0,a)
  function column(x,y,z,h,r,yaw=0) {
    box(sand,x,y+.15*r,z,2.9*r,.3*r,2.9*r,0,yaw)
    cyl(marble,x,y+h/2,z,r,h-.3*r)
    box(marble,x,y+h-.21*r,z,3.1*r,.42*r,3.1*r,0,yaw)
  }
  const none = () => {}
  return {box,cyl,ball,rod,rim,cone,column,run:none,ring:none}
}

function motes({T,scene,a,p,updates,twilight},size,height) {
  const positions = new Float32Array(3*48)
  for (let i=0;i<48;i++) {
    const r = size * Math.sqrt((i+.5)/48)
    positions.set([Math.sin(2.4*i)*r, .45+height*((i*.411)%1), Math.cos(2.4*i)*r],3*i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0}, dusk:twilight},
    vertexShader:`
      uniform float time;
      varying float flicker;
      void main(){
        vec3 pos = position;
        float phase = time * .72 + pos.y*3. + pos.z;
        flicker = .6+.4*sin(phase*2.);
        pos.xy += vec2(sin(phase),cos(phase*1.3))*.34;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        gl_PointSize=clamp(190.*flicker/gl_Position.w,2.,28.);
      }`,
    fragmentShader:`
      varying float flicker;
      uniform float dusk;
      void main(){
        float r = length(gl_PointCoord-.5);
        float k = pow(max(0.,1.-r*2.),3.);
        gl_FragColor = vec4(1.,.88,.48,k*flicker*(2.+dusk));
      }`,
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  })
  const sparks=new T.Points(g,material)
  sparks.position.set(...p(0,0,0))
  sparks.rotation.y=a
  scene.add(sparks)
  updates.push(t => { material.uniforms.time.value=t })
}

function sanctuary(site) {
  const {box,cyl,ball,rim,rod,cone,tri,spine,taper,run,dentil,turn}=site
  const pillars=[], fires=[]
  for (let i=0;i<4;i++) box(i%2 ? marble : sand,0,i*.17+.07,0,8.5-.54*i,.22,14.8-.54*i)
  const floor=.69
  box(teal,0,floor,0,3.6,.02,12.85)
  box(sand,0,floor+.01,0,3.25,.022,12.81)
  for (let i=-3;i<6;i++) {
    box(marble,0,floor+.025,i,1,.012,1,0,Math.PI/4)
    box(gold,0,floor+.032,i,.42,.01,.42,0,Math.PI/4)
  }
  for (const side of [-1,1]) {
    for (let i=-2;i<=2;i++) pillars.push([side*2.94,i*2.9])
    pillars.push([side*1.03,-5.8],[side*1.62,5.8])
    // Ceremonial braziers mark the landing, leaving the centre aisle clear.
    const x=side*2.55
    cyl(stone,x,1.36,6.35,.17,1.4)
    cyl(gold,x,2,6.35,.32,.15)
    site.flame.ball(lampGlass(0xffdf8a),x,2.17,6.35,.2,.11,.2)
    if (site.live) fires.push([...site.p(x,2.05,6.35),.62,1.25])
    else site.flame.cone(lampGlass(0xffdf8a),x,2.67,6.35,.15,.5)
    pillars.push([x,6.35])
  }
  for (const [x,z] of pillars) {
    if (z<6) site.column(x,floor,z,5.3,.35)
  }

  // Open cella with a beamed ceiling, painted frieze and tiled gable.
  for (const side of [-1,1]) {
    box(sand,side*2.94,6.1,0,.98,.34,12.62)
    box(teal,side*3.37,6.44,0,.1,.37,12.52)
    box(gold,side*3.44,6.68,0,.12,.12,12.9)
    for (let i=-7;i<=7;i++) box(gold,side*3.44,6.44,i*.83,.1,.22,.22,0,0)
    run([side*3.46,6.57,-6.3],[side*3.46,6.57,6.3],.21,dentil(marble,.12))
    run([side*3.95,6.79,-6.3],[side*3.95,6.79,6.3],.63,(x,y,z)=>{
      ball(gold,x,y,z,.05,.15,.09)
      ball(gold,x,y-.09,z,.055,.06,.15)
    })
    const z=side*6.26
    run([-3.55,6.35,z+side*.21],[3.55,6.35,z+side*.21],.21,dentil(marble,.12))
    box(marble,0,6.19,z,7.24,.4,.38)
    box(gold,0,6.48,z,7.34,.16,.46)
    tri(teal,[-3.79,6.54,z],[3.79,6.54,z],[0,8.23,z])
    rim(gold,0,7.19,z+side*.07,.53,.048,true)
    ball(marble,0,7.14,z+side*.07,.21,.16,.09)
    for (const j of [-1,0,1]) ball(gold,j*.22,7.35-.075*Math.abs(j),z+side*.08,.091,.12,.07)
    for (const j of [-1,1]) rod(gold,.064,[j*.72,6.77,z+side*.06],[j*2.33,6.77,z+side*.06])
    box(lapis,side*1.92,7.445,0,4.36,.26,13.1,-side*.416)
    // Glazed pans overlap down the pitch. Retain the dark deck in the gaps.
    if(site.live){
      const glaze=[0x175967,0x257683,0x205165,0x337d82,0x205666,0x24697b,0x236578]
      for(let i=-10;i<10;i++) for(let j=0;j<9;j++){
        const seed=Math.sin(i*83+j*131+side*11)
        const at=(u,v,lift)=>{
          const t=(j+v)/9
          return [side*t*3.93,8.46-1.735*t+lift,(i+u)*.642]
        }
        const pan=Array.from({length:3},(_,row)=>Array.from({length:7},(_,k)=>{
          const bow=.115*Math.pow(Math.abs(k/3-1),3)
          return at(k/6,row?1.03+.036*seed:0,bow+[.003,.067+.019*seed,-.022][row])
        }))
        site.loft((row,k)=>row===2?0x153545:k===1?0x43888a:glaze[Math.floor((seed+1)*3.49)],pan)
      }
    }else for(let i=-10;i<=10;i++) rod(teal,.085,[0,8.425,i*.642],[side*3.93,6.69,i*.642])
    for (const j of [-1,1]) rod(gold,.099,[0,8.43,j*6.55],[side*3.93,6.69,j*6.55])
    cone(gold,0,8.84,side*6.28,.245,1.15)
  }
  rod(gold,.13,[0,8.4,-6.58],[0,8.4,6.58])
  for (const z of [-5.8,-2.9,0,2.9,5.8]) box(stone,0,6.23,z,6.5,.49,.3)
  box(sand,0,6.655,0,6.78,.24,12.5)
  // Gilded coffers between the ceiling beams.
  for (const z of [-4.35,-1.45,1.45,4.35]) for (const x of [-1.5,0,1.5]) {
    box(lapis,x,6.525,z,1.24,.04,2.2)
    for (const s of [-1,1]) {
      box(gold,x+s*.62,6.49,z,.06,.08,2.3)
      box(gold,x,6.49,z+s*1.1,1.24,.08,.06)
    }
    ball(gold,x,6.49,z,.13,.06,.13)
  }

  // The island's guardian is carved from pearl marble, with a curled tail.
  cyl(stone,0,.87,-2.2,1.63,.4)
  cyl(teal,0,1.12,-2.2,1.51,.21)
  cyl(gold,0,1.24,-2.2,1.42,.07)
  ball(pearl,0,2.31,-2.23,.95,1.2,.85)
  ball(pearl,0,3.89,-2,1.2,1,.98)
  rim(gold,0,3.78,-3.14,1.78,.084,true)
  for(let i=0;i<13;i++) {
    const a=i*Math.PI/12
    site.flame.ball(lampGlass(0xffdf8a),1.77*Math.cos(a),3.78+1.77*Math.sin(a),-3.14,.1,.1,.1)
  }
  for (const s of [-1,1]) {
    ball(pearl,s*.48,1.57,-1.59,.36,.34,.57)
    taper(pearl,[s*.71,4.32,-1.98],[s*1.05,5.38,-2.04],[.42,-s*.15,0],[0,0,.36],1.25)
    taper(0xe8a38a,[s*.72,4.38,-1.79],[s*1,5.12,-1.9],[.27,-s*.1,0],[0,0,.24],1.25)
    ball(lapis,s*.48,3.94,-1.102,.185,.23,.086)
    ball(azure,s*.48,3.9,-1.065,.127,.154,.078)
    ball(pearl,s*.445,4.025,-1.01,.053,.057,.035)
    for (const j of [-1,1]) rod(gold,.025,[s*.55,3.73,-1.14],[s*1.27,3.7+j*.16,-1.28])
  }
  ball(bronze,0,3.65,-1.035,.144,.104,.069)
  cyl(teal,0,3.09,-2.17,.92,.17)
  ball(gold,0,2.98,-1.2,.244,.244,.19)
  spine(pearl,Array.from({length:15},(_,i)=>{
    const a=i*.29
    return [1+.56*Math.sin(a),2.11-.58*Math.cos(a),i>12 ? (14-i)*.17 : .225]
  }),-2.3)
  if (fires.length) flames(site.scene,fires)
  motes(site,3.6,5.1)
  return {
    blocked: (u,w) => u*u+(w+2.2)**2 < 1.88**2 || pillars.some(([x,z])=>(u-x)**2+(w-z)**2<.61**2),
    ground: (u,w) => {
      const d=Math.min(4.25-Math.abs(u),7.4-Math.abs(w))
      if (d>=0) return .18+.17*Math.min(3,Math.floor(d/.27))
    },
  }
}
function temple(site) {
  const {cyl,box,rim,rod,ball,cone,spine,taper,ring,dentil,turn}=site
  const pillars=[]
  for (let i=0;i<4;i++) cyl(i%2?marble:sand,0,.07+i*.175,0,5.97-i*.38,.22)
  for (let i=0;i<10;i++) {
    const a=tau*(i+.5)/10, x=4.22*Math.sin(a), z=4.22*Math.cos(a)
    pillars.push([x,z])
    site.column(x,.7,z,5.05,.31,a)
    cone(teal,x,6.48,z,.36,.73)
    site.flame.ball(lampGlass(0xffdf8a),x,6.94,z,.12,.16,.12)
    const b=a+tau/20
    // Gilt garlands hang from column to column.
    if (site.live) {
      const at=t=>{
        const q=a+.09+(tau/10-.18)*t
        return [4.22*Math.sin(q),5.42-.62*4*t*(1-t),4.22*Math.cos(q)]
      }
      for (let i=0;i<18;i++) {
        rod(gold,.022,at(i/18),at((i+1)/18))
        if (i%3===0 && i) ball(i===9 ? azure : pearl,...at(i/18),i===9?.085:.055,i===9?.12:.055,i===9?.085:.055)
      }
    }
  }
  for (const [col,r,y,h] of [[teal,2.24,.75,.14],[sand,2.02,.98,.39],[gold,2,1.21,.1],[azure,1.94,1.26,.08]]) cyl(col,0,y,0,r,h)
  // One continuous entablature carries the ten columns.
  if (site.live) {
    const course=(col,points)=>turn(col,0,0,0,[...points,points[0]],120)
    course(sand,[[3.68,5.73],[4.76,5.73],[4.76,5.82],[4.8,5.83],[4.8,5.93],[3.64,5.93],[3.64,5.83],[3.68,5.82]])
    course(teal,[[3.74,5.93],[4.7,5.93],[4.7,6.15],[3.74,6.15]])
    course(gold,[[3.7,6.12],[4.74,6.12],[4.77,6.15],[4.74,6.18],[3.7,6.18]])
    ring(0,6.04,0,4.71,60,(x,y,z,t)=>ball(gold,x,y,z,.05,.05,.03,0,t))
    ring(0,6.225,0,4.79,130,dentil(marble,.1))
    ring(0,6.225,0,3.65,100,dentil(marble,.1))
    course(marble,[[3.5,6.27],[4.94,6.27],[4.99,6.32],[5.03,6.4],[5.03,6.44],[3.41,6.44],[3.41,6.4],[3.45,6.32]])
    course(teal,[[3.85,6.44],[4.6,6.44],[4.6,6.455],[3.85,6.455]])
    for (const R of [3.85,4.6,5.03]) rim(gold,0,6.45,0,R,.022)
    ring(0,6.46,0,4.225,30,(x,y,z,t)=>{ if(Math.round(t/tau*30-.5)%3) ball(gold,x,y,z,.09,.02,.09) })
  }
  if (site.live) {
    // The sea lifts the whale on one twisting swell, breaking into foam below.
    site.loft((i,j)=>Math.floor((j-1)/6)%2 ? azure : 0xc4e6e8,Array.from({length:29},(_,i)=>{
      const t=i/28, R=.5+1.28*(1-t)**2.4
      return Array.from({length:97},(_,j)=>{
        const b=(j%96)*tau/96, k=R*(1+.085*Math.cos(8*b)*(1-.5*t)), q=b+1.5*t
        return [-.5*t*t+k*Math.sin(q),1.28+2.75*t,k*Math.cos(q)]
      })
    }))
    ring(0,1.33,0,1.7,34,(x,y,z,t)=>{
      const k=.1+.05*Math.sin(t*9)
      ball(pearl,x,y,z,k,k*.8,k)
    })
    turn(marble,0,0,0,[[1.88,1.15],[2.02,1.15],[2.1,1.22],[2.1,1.32],[2.02,1.38],[1.92,1.36],[1.88,1.28]],120)
  } else ball(azure,0,2.02,0,.66,1.29,.66)
  // A breaching whale rises above the open roof. Loft the spine to taper
  // continuously into the tail stock, and paint the belly a cooler shade.
  // It rides the swell, so the live view carries it on a part of its own.
  const rider=site.live ? site.part() : site, heart=site.live ? [.2,4.6,0] : [0,0,0]
  const afloat=v=>v.map((n,k)=>n-heart[k]), body=(col,points,z,...rest)=>rider.spine(col,points.map(([x,y,r])=>[x-heart[0],y-heart[1],r]),z,...rest)
  const back=[[-2.34,3.98,.14],[-1.9,3.58,.27],[-1.2,3.68,.53],[-.61,4.1,.79],
    [-.22,4.94,.97],[.42,5.69,1.08],[1.29,6.16,1.05],[2.08,6.27,.79],[2.51,6.28,.4],[2.68,6.27,.07]]
  body((i,j)=>j>10&&j<=22 ? 0xc4e6e8 : pearl,back,0)
  for (const s of [-1,1]) {
    rider.taper(pearl,afloat([.02,4.98,s*.55]),afloat([-.49,4.05,s*2.18]),[.21,.42,s*.1],[.1,-.05,0])
    rider.taper(pearl,afloat([-2.38,4.05,0]),afloat([-2.65,4.78,s*1.33]),[.29,-.31,0],[.06,.056,0])
    rider.ball(lapis,...afloat([1.71,6.12,s*.94]),.12,.12,.091)
    rider.ball(gold,...afloat([1.74,6.15,s*.99]),.061,.061,.061)
    body(azure,[[1,7.05,.05],[1+s*.03,7.6,.075],[1+s*.2,8.05,.1],[1+s*.55,8.22,.11],[1+s*.84,8,.09],[1+s*.8,7.76,.06],[1+s*.66,7.78,.015]],0,48,16)
    for (let i=0;i<4;i++) rider.ball(0xc4e6e8,...afloat([1+s*(.88+.07*i),7.6-.24*i,.08*Math.sin(i*3)]),.06-.009*i,.085-.012*i,.06-.009*i)
  }
  if (site.live) {
    const whale=rider.finish(...heart), y=whale.position.y
    site.updates.push(t=>{
      whale.position.y=y+.09*Math.sin(t*.9)
      whale.rotation.z=.045*Math.sin(t*.9+1.1)
      whale.rotation.x=.03*Math.sin(t*.57)
    })
    // The spout breaks into spray and the swell sheds water around the basin.
    const jet=(from,u,w,up,fall,spread,size)=>{
      const [a,,b]=site.p(u,0,w), [x,,z]=site.p(0,0,0)
      return {from:site.p(...from),out:[a-x,b-z],up,fall,spread,size}
    }
    droplets(site.scene,[...[-1,1].map(s=>jet([1+s*.2,8,0],s*.75,0,2.4,6.6,.9,.055)),
      ...Array.from({length:7},(_,i)=>jet([-.3+.5*Math.sin(i*.9),3.4,.5*Math.cos(i*.9)],.75*Math.sin(i*.9),.75*Math.cos(i*.9),1.6,2.1,.35,.045))],site.twilight)
  }
  motes(site,4,7)
  return {
    blocked:(u,w)=>u*u+w*w<2.25**2 || pillars.some(([x,z])=>(u-x)**2+(w-z)**2<.58**2),
    ground:(u,w)=>{
      const d=5.90-Math.hypot(u,w)
      if (d>=0) return .18+.175*Math.min(3,Math.floor(d/.38))
    },
  }
}

// An inset rounded opening. Place in the tangent frame of a drum or flat wall.
function opening({box,ball},x,y,z,r,h,a=0,col=lapis) {
  const s=Math.sin(a), c=Math.cos(a)
  for(const [color,w,offset] of [[sand,r+.15,0],[col,r,.05]]) {
    box(color,x+s*offset,y+h/2,z+c*offset,2*w,h,.17,0,a)
    ball(color,x+s*offset,y+h,z+c*offset,w,w,.096,0,a)
  }
  box(gold,x+s*.15,y+(h+r)/2,z+c*.15,.055,h+r,.05,0,a)
  box(bronze,x+s*.15,y+h,z+c*.15,2*r,.075,.05,0,a)
  box(marble,x,y-.04,z,r*2+.44,.18,.42,0,a)
}

function mill(site) {
  const {cyl,cone,rod,ball,turn,rim,box,ring,dentil,baluster,updates}=site
  const {loft,strut,finish}=site.part()
  // Tapered plaster tower with an ochre skirt and a barrel tile roof.
  turn(marble,0,0,0,[[3.14,0],[2.24,10.04]])
  // A narrow gallery wraps the tower below the sail axle.
  turn(sand,0,0,0,[[2.7,3.42],[2.9,3.5],[3.12,3.72],[3.32,3.76],[3.32,3.88],[2.7,3.88]])
  ring(0,3.6,0,3.02,56,dentil(marble,.17))
  ring(0,3.88,0,3.2,48,baluster(sand,.92))
  turn(marble,0,0,0,[[3.11,4.35],[3.3,4.35],[3.32,4.4],[3.29,4.46],[3.12,4.46],[3.09,4.4],[3.11,4.35]])
  turn(sand,0,0,0,[[2.42,7.82],[2.52,7.85],[2.52,7.97],[2.4,8]])
  ring(0,9.87,0,2.38,44,dentil(sand,.2))
  cyl(stone,0,.39,0,3.24,.85)
  cyl(sand,0,.92,0,3.19,.23)
  for (let i=0;i<8;i++) {
    const a=tau*i/8
    if (i%2===0) opening(site,3.16*Math.sin(a),.18,3.16*Math.cos(a),i===0 ? .84 : .41,1.76,a,i===0?teal:lapis)
    else opening(site,2.55*Math.sin(a),4.66,2.55*Math.cos(a),.35,.96,a)
    opening(site,2.28*Math.sin(a),8.38,2.28*Math.cos(a),.29,.62,a)
    rod(bronze,.11,[2.19*Math.sin(a),9.48,2.19*Math.cos(a)],[2.72*Math.sin(a),10.04,2.72*Math.cos(a)])
  }
  cyl(bronze,0,10.07,0,2.81,.24)
  cone(tile,0,11.34,0,2.95,2.61)
  for (let i=0;i<32;i++) {
    const a=tau*i/32, s=Math.sin(a), c=Math.cos(a)
    rod(tile,.09,[.2*s,12.47,.2*c],[2.95*s,10.04,2.95*c])
  }
  cone(gold,0,12.74,0,.32,.81)
  rod(iron,.24,[0,8.04,1.57],[0,8.04,3.98])
  ball(bronze,0,8.04,4.09,.52,.52,.4)
  ball(gold,0,8.04,4.4,.25,.25,.19)
  // Fabric, spars and guy lines rotate together around one axle.
  const step=tau/10
  for (let i=0;i<10;i++) {
    const point=(r,da,z=0)=>[Math.sin(step*i+da)*r,Math.cos(step*i+da)*r,z]
    strut(bronze,point(.2,0),point(5.99,0),.085,.04)
    // The cloth bellies between the spar and its free edge, with a dyed hem.
    const luff=point(.84,.025), head=point(5.76,.009), clew=point(5.55,.46,.27)
    loft(k=>k>18 ? teal : pearl,Array.from({length:21},(_,k)=>{
      const t=.02+.049*k
      return Array.from({length:11},(_,j)=>{
        const v=j/10, belly=[0,0,.05+.24*t*Math.sin(Math.PI*v)]
        return luff.map((q,n)=>q+t*(head[n]-q+v*(clew[n]-head[n]))+belly[n])
      })
    }))
    strut(iron,point(5.94,0),point(5.94,step),.022)
    strut(gold,point(3,0),point(5.55,step),.024)
  }
  const rotor=finish(0,8.04,3.82)
  updates.push(t=>{rotor.rotation.z=t*.27})
  return {blocked:(u,w)=>u*u+w*w<3.51**2}
}
function observatory(site) {
  const {cyl,rim,rod,ball,box,turn,ring,dentil,baluster}=site
  // Everything above the drum turns with the telescope. The two hoops spin on their own.
  const top=site.live ? site.part() : site, axisY=8.42, low=site.live ? axisY : 0
  const hoops=site.live ? [site.part(),site.part()] : [site,site]
  cyl(stone,0,.35,0,5.7,.79)
  cyl(sand,0,.8,0,5.62,.13)
  cyl(marble,0,3,0,5,4.37)
  // The entablature oversails the capitals, so every column carries it.
  cyl(sand,0,5.24,0,5.56,.18)
  cyl(lapis,0,5.42,0,5.5,.2)
  cyl(gold,0,5.53,0,5.54,.035)
  cyl(marble,0,5.655,0,5.72,.13)
  rim(gold,0,5.69,0,5.72,.028)
  cyl(sand,0,6.99,0,4.66,2.74)
  const sin=Math.sin, cos=Math.cos
  for(let i=0;i<16;i++) {
    const a=tau*i/16, b=a+tau/32
    site.column(5.23*sin(b),.86,5.23*cos(b),4.3,.21,b)
    opening(site,5.02*sin(a),i===0 ? .18 : 1.45,5.02*cos(a),.55,i===0?3.6:2.28,a,i===0?teal:lapis)
    opening(site,4.6*sin(b),6.01,4.6*cos(b),.39,1.39,b,iron)
    for(let j=0;j<14;j++) {
      const v=tau*j/56, w=tau*(j+1)/56
      const rib=t=>[4.85*cos(t)*sin(a),8.42-low+4.12*sin(t),4.85*cos(t)*cos(a)]
      top.rod(gold,.064,rib(v),rib(w))
    }
  }
  cyl(bronze,0,8.42,0,5,.31)
  ring(0,5.565,0,5.56,130,dentil(marble,.09))
  ring(0,8.17,0,4.78,84,dentil(marble,.2))
  ring(0,5.72,0,5.4,96,(x,y,z,t)=>{ if(Math.round(t/tau*96-.5)%6) baluster(marble,1)(x,y,z) })
  rim(gold,0,6.26,0,5.4,.055)
  ring(0,5.72,0,5.4,16,(x,y,z,t)=>{
    const k=t-tau/32, u=5.4*Math.sin(k+tau/192), w=5.4*Math.cos(k+tau/192)
    box(marble,u,y+.31,w,.27,.62,.27,0,k)
    turn(teal,u,y+.62,w,[[.17,0],[.18,.04],[.11,.1],[.05,.42],[.018,.72]],20)
    ball(gold,u,y+1.37,w,.045,.05,.045)
  })
  // Horizontal straps complete the gilded cage over the enamel dome.
  for (const t of [.3,.66,1.04]) top.rim(gold,0,8.42-low+4.12*Math.sin(t),0,4.86*Math.cos(t),.05)
  if (site.live) top.turn(teal,0,0,0,Array.from({length:29},(_,i)=>[4.85*Math.cos(i*Math.PI/56),4.12*Math.sin(i*Math.PI/56)]),96,0,true)
  else site.dome(teal,0,8.42,0,4.85,4.12)
  // Telescope in a brass collar. The front lens points over the rooftops.
  const axis=d=>[d*.5,8.44-low+d*.55,d*.67]
  for (const [col,d,e,r] of [[iron,3,5.93,1.05],[gold,4.5,5.15,1.26],[bronze,5.9,8.33,.85],
    [gold,6,6.31,.96],[gold,8,8.47,1.03],[lapis,8.42,8.6,.94],[azure,8.59,8.63,.78]]) top.rod(col,r,axis(d),axis(e))
  cyl(iron,0,12.67,0,.18,1.57)
  site.flame.ball(lampGlass(0xffdf8a),0,14,0,.51,.51,.51)
  const orb=site.live ? 0 : 14
  hoops[0].rim(gold,0,orb,0,1.18,.083,true)
  hoops[1].rim(gold,0,orb,0,1.54,.095)
  hoops[1].rod(gold,.074,[-1.12,orb-1.14,0],[1.12,orb+1.14,0])
  hoops[1].ball(gold,1.12,orb+1.14,0,.18,.18,.18)
  if (site.live) {
    const crown=top.finish(0,axisY,0), [inner,outer]=hoops.map(h=>h.finish(0,14,0)), yaw=crown.rotation.y
    // It follows a star, pauses to look, then swings to the next one.
    const aims=[0,.55,-.35,.9,.2,-.7]
    site.updates.push(t=>{
      const beat=t/16, i=Math.floor(beat), f=Math.min(1,Math.max(0,(beat-i-.45)/.55)), ease=f*f*(3-2*f)
      crown.rotation.y=yaw+aims[i%6]+(aims[(i+1)%6]-aims[i%6])*ease
      inner.rotation.set(0,yaw+t*.42,0)
      outer.rotation.set(.38*Math.sin(t*.23),yaw-t*.27,.30*Math.cos(t*.23))
    })
  }
  return {blocked:(u,w)=>u*u+w*w<5.95**2}
}
function monastery(site) {
  const {box,cyl,cone,ball,rod,rim,turn,dome,run,ring,dentil,baluster}=site
  // Nave and apse are set back, leaving the eastern coastal path open.
  box(marble,-2,2.32,-.52,6.76,4.78,8.6)
  box(stone,-2,.28,-.52,7,.65,8.78)
  box(sand,-2,4.69,-.52,7,.34,8.89)
  box(teal,-2,4.92,-.52,7.14,.15,9)
  cyl(marble,-2,5.95,-1.55,2.73,2.12)
  cyl(gold,-2,7.07,-1.55,2.86,.17)
  ring(-2,6.9,-1.55,2.79,56,dentil(marble,.17))
  for (let i=0;i<12;i++) for (let j=0;j<12;j++) {
    const a=tau*i/12, at=t=>[-2+2.88*Math.cos(t)*Math.sin(a),7.08+2.62*Math.sin(t),-1.55+2.88*Math.cos(t)*Math.cos(a)]
    rod(gold,.036,at(j*tau/48),at((j+1)*tau/48))
  }
  for (const t of [.42,.9]) rim(gold,-2,7.08+2.62*Math.sin(t),-1.55,2.88*Math.cos(t),.034)
  // Dentilled eaves and a roof balustrade, broken at each corner by a pier.
  for (const s of [-1,1]) {
    run([-2+s*3.46,4.43,-4.7],[-2+s*3.46,4.43,3.7],.28,dentil(marble,.19))
    run([-2-3.3,4.43,-.52+s*4.38],[-2+3.3,4.43,-.52+s*4.38],.28,dentil(marble,.19))
    run([-2+s*3.36,5,-4.7],[-2+s*3.36,5,3.6],.24,baluster(sand,.9))
    run([-2-3.2,5,-.52+s*4.26],[-2+3.2,5,-.52+s*4.26],.24,baluster(sand,.9))
    box(marble,-2+s*3.36,5.5,-.52,.2,.1,8.7)
    box(marble,-2,5.5,-.52+s*4.26,6.9,.1,.2)
    for (const t of [-1,1]) {
      const x=-2+s*3.36, z=-.52+t*4.26
      box(marble,x,5.32,z,.34,.68,.34)
      turn(teal,x,5.66,z,[[.22,0],[.23,.05],[.13,.12],[.06,.5],[.02,.82]],20)
      ball(gold,x,6.51,z,.055,.06,.055)
      // Dressed quoins alternate along the corner of the nave.
      for (let k=0;k<9;k++) box(sand,-2+s*3.36,.82+k*.42,-.52+t*4.28,k%2?.34:.56,.37,k%2?.56:.34)
    }
  }
  run([1.15,4.93,3.5],[3.95,4.93,3.5],.27,dentil(sand,.18))
  dome(teal,-2,7.08,-1.55,2.86,2.6)
  cone(gold,-2,9.89,-1.55,.28,.9)
  for (let i=0;i<10;i++) {
    const a=tau*i/10
    opening(site,-2+2.68*Math.sin(a),5.3,-1.55+2.68*Math.cos(a),.28,.93,a)
  }
  for (const s of [-1,1]) {
    for (let j=-3;j<=2;j+=2) opening(site,-2+3.38*s,1.12,j,.43,1.91,s*Math.PI/2)
    opening(site,-2+s*2,1.12,3.79,.41,1.91)
    opening(site,-2+s*1.12,1.12,-4.82,.41,1.91,Math.PI)
  }
  opening(site,-2,.16,3.8,.95,2.43,0,teal)
  // Three bronze bells in the open campanile beside the nave.
  box(sand,2.54,2.53,1.79,2.85,5.16,3.32)
  box(marble,2.54,5.18,1.79,3.32,.38,3.56)
  opening(site,2.55,.19,3.45,.62,1.96)
  function belfry(x,y,w,r) {
    for (const s of [-1,1]) for (const t of [-1,1]) site.column(x+w*s,y,1.79+w*t,2,.18)
    box(marble,x,y+2.05,1.79,2*w+.77,.24,2*w+.77)
    rod(iron,.075,[x-w,y+1.73,1.79],[x+w,y+1.73,1.79])
    // A swinging bell hangs from its beam, so its part starts at the pivot.
    const bell=site.live ? site.part() : site, o=site.live ? [0,-1.73,0] : [x,y,1.79]
    bell.turn(bronze,...o,[[.55,1.4],[.8,.95],[.94,.74],[1.03,.72],[1.06,.76],[1,.85],[.84,1.02],
      [.73,1.25],[.66,1.45],[.5,1.6],[.24,1.68],[0,1.7]].map(([q,h])=>[q*r,h]),64)
    bell.cyl(gold,o[0],o[1]+.84,o[2],r*1.035,.045)
    if (!site.live) return ball(gold,x,y+.57,1.79,r*.29,.27,r*.29)
    const clapper=site.part()
    clapper.rod(iron,.035,[0,-.1,0],[0,-1.1,0])
    clapper.ball(gold,0,-1.16,0,r*.29,.27,r*.29)
    const hung=bell.finish(x,y+1.73,1.79), tongue=clapper.finish(x,y+1.73,1.79)
    // Small bells swing faster. A peal builds, fades and leaves a short silence.
    const rate=2.5/Math.sqrt(r), delay=y*1.3
    site.updates.push(t=>{
      const peal=Math.max(0,Math.sin((t+delay)*.16))**.6, swing=Math.sin(t*rate+delay)
      hung.rotation.x=(.05+.36*peal)*swing
      tongue.rotation.x=(.03+.44*peal)*Math.sin(t*rate+delay-.7)
    })
  }
  belfry(2.54,5.37,1.14,.81)
  belfry(2.54,7.51,.79,.55)
  belfry(2.54,9.65,.58,.4)
  dome(teal,2.54,11.79,1.79,1.1,1.01)
  cone(gold,2.54,13.1,1.79,.14,.84)
  // A bougainvillea trails along the front, clear of the door heads.
  for (let i=0;i<15;i++) {
    const [x,y,z]=site.p(-5.1+i*.44,4.2-.45*Math.sin(i*.47)**2,3.98)
    site.batch.cluster(i%5 ? 'pink' : 'lemon',x,y,z,1.25,.95,site.a+.3*Math.sin(i*2.1),.4*Math.sin(i*1.7))
  }
  return {blocked:(x,z)=> Math.abs(x+2)<3.75 && Math.abs(z+.52)<4.8 ||
    Math.abs(x-2.54)<1.76 && Math.abs(z-1.79)<2.02}
}
function theatre(site) {
  const {cyl,rim,box,ball,cone,tri,quad,ring,dentil,baluster}=site
  // An open, sea-facing cavea. Three stair aisles give half-height steps
  // between benches. All three are part of the same walkable mesh.
  cyl(marble,0,.03,0,4.5,.18)
  rim(teal,0,.12,0,3.84,.04)
  rim(gold,0,.12,0,2.65,.048)
  for(let i=0;i<12;i++) {
    const a=tau*i/12
    box(i%2?gold:teal,1.48*Math.sin(a),.12,1.48*Math.cos(a),.34,.024,1.88,0,a)
  }
  const n=36
  const stair=i=>[8,9,17,18,26,27].includes(i)
  function vertex(i,r,y) {
    const a=Math.PI*i/n
    return [r*Math.cos(a),y,-r*Math.sin(a)]
  }
  // Round each bench without moving the stairs or the walkable steps.
  function arcs(i,draw) {
    for (let k=0;k<4;k++) draw(i+k/4,i+(k+1)/4)
  }
  function step(i,r,R,y,Y,top,face) {
    arcs(i,(u,v)=>{
      quad(top,vertex(u,r,Y),vertex(v,r,Y),vertex(v,R,Y),vertex(u,R,Y))
      quad(face,vertex(u,r,Y),vertex(v,r,Y),vertex(v,r,y),vertex(u,r,y))
    })
    for (const j of [i,i+1]) quad(face,vertex(j,r,y),vertex(j,r,Y),vertex(j,R,Y),vertex(j,R,y))
  }
  for(let i=0;i<n;i++) {
    for (let j=0;j<8;j++) {
      const r=4.26+j*.75, y=.12+j*.35
      if (stair(i)) {
        step(i,r,r+.375,y,y+.175,sand,stone)
        step(i,r+.375,r+.75,y+.175,y+.35,sand,stone)
      } else {
        step(i,r,r+.75,i===0||i===n-1?-.15:y,y+.35,(i+j)%3?marble:sand,stone)
      }
    }
    step(i,10.26,10.8,-.11,3.51,sand,stone)
    arcs(i,(u,v)=>quad(sand,vertex(u,10.8,-.11),vertex(u,10.8,3.51),vertex(v,10.8,3.51),vertex(v,10.8,-.11)))
    if (i%4===0 && i>0) {
      const [x,,z]=vertex(i,10.53,0)
      site.column(x,3.51,z,2.41,.23,Math.atan2(x,z))
      cone(teal,x,6.28,z,.48,.79)
      site.flame.ball(lampGlass(0xffdf8a),x,6.79,z,.13,.18,.13)
    }
  }
  // A moulded parapet joins the rear columns, with a dentilled outer cornice.
  const front=Math.PI/2
  ring(0,3.51,0,10.53,116,baluster(sand,.95),front,front+Math.PI)
  ring(0,3.3,0,10.92,120,dentil(marble,.17),front,front+Math.PI)
  if (site.live) {
    const arc=(col,r,y,wire)=>site.loft(col,Array.from({length:121},(_,i)=>{
      const [x,,z]=vertex(i*n/120,r,0), k=[x/r,0,z/r]
      return Array.from({length:9},(_,j)=>{
        const b=(j%8)*tau/8
        return [x+k[0]*wire*Math.cos(b),y+wire*Math.sin(b),z+k[2]*wire*Math.cos(b)]
      })
    }))
    arc(marble,10.53,4.04,.075)
    arc(gold,10.26,3.51,.04)
  }
  // The hill road sees the back of the cavea first. Each blind arch
  // follows the drum, with its own keystone and a recessed painted panel.
  for (let j=0;j<12;j++) {
    const angle=(j+.5)*Math.PI/12, yaw=Math.PI/2+angle
    const at=(u,h,r)=>[r*Math.cos(angle)-u*Math.sin(angle),h,-r*Math.sin(angle)-u*Math.cos(angle)]
    const band=(col,u,h,r,w,b,d)=>box(col,...at(u,h,r),w,b,d,0,yaw)
    const arch=(t,r,d)=>at(Math.cos(t)*r,1.72+Math.sin(t)*r,d)
    const paint=j%3 ? lapis : teal
    band(paint,0,.99,10.77,1.88,1.48,.094)
    for(let k=0;k<36;k++) {
      const t=k*Math.PI/36,b=t+Math.PI/36
      tri(paint,arch(t,.96,10.823),arch(b,.96,10.823),at(0,1.72,10.823))
      quad(Math.floor(k/3)%2?marble:sand,arch(t,.94,10.945),arch(b,.94,10.945),
        arch(b,1.15,10.945),arch(t,1.15,10.945))
      quad(stone,arch(t,.94,10.945),arch(b,.94,10.945),arch(b,.94,10.79),arch(t,.94,10.79))
    }
    for(const side of [-1,1]) {
      band(marble,side*1.04,1,10.84,.22,1.54,.22)
      band(gold,side*1.04,1.69,10.87,.34,.12,.25)
    }
    band(gold,0,2.765,10.91,.23,.34,.145)
    band(marble,0,.31,10.81,2.79,.19,.21)
    band(marble,0,3.43,10.81,2.9,.16,.24)
    band(teal,0,3.24,10.81,2.85,.18,.14)
    band(gold,0,3.09,10.81,2.85,.046,.16)
    // Alternate a golden sunburst with a lyre in relief.
    if(j%2) {
      for(const side of [-1,1]) {
        site.rod(gold,.053,at(side*.17,1.09,10.88),at(side*.44,1.4,10.88))
        site.rod(gold,.053,at(side*.44,1.4,10.88),at(side*.34,2.02,10.88))
        ball(gold,...at(side*.34,2.02,10.88),.084,.084,.084)
      }
      for(let k=-2;k<=2;k++)band(sand,k*.107,1.54,10.88,.022,.72,.024)
      band(gold,0,1.88,10.88,.85,.06,.07)
      band(gold,0,1.15,10.88,.55,.14,.08)
    } else {
      ball(gold,...at(0,1.56,10.871),.255,.255,.074,0,yaw)
      for(let k=0;k<12;k++) {
        const t=k*tau/12, r=k%2?.48:.65
        site.rod(k%2?sand:gold,.036,at(.32*Math.cos(t),1.56+.32*Math.sin(t),10.873),
          at(r*Math.cos(t),1.56+r*Math.sin(t),10.873))
      }
    }
  }
  return {
    blocked:(x,z)=>{
      const r=Math.hypot(x,z)
      return r>10.03 && r<11.09 && z<=.26 ||
        r>5.05 && r<10.26 && Math.abs(z)<.22
    },
    ground:(x,z)=>{
      const r=Math.hypot(x,z)
      if (z>0 || r<4.26) return r<4.5 ? .12 : null
      if (r>10.26) return null
      const i=Math.floor(Math.atan2(-z,x)*n/Math.PI)
      const h=stair(i) ? .175 : .35
      return .12+h*(1+Math.floor((r-4.26)*.35/(.75*h)))
    },
  }
}
