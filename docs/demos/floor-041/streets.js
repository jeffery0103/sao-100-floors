import { lampGlass } from './assets/materials/palette.js'
import { streetFurniture } from './assets/street/courts.js'
import { outlineYards, paveYards } from './yards.js'

// Keep front doors, stoops, shortcuts and the collision raster in the same
// local frame as the house kit. A positive local Z points out to the street.
export function layStreets({kit,ctx,boxes,random,free,streetAt,reserved,elevation,
  mask,streets,size,shade,batch,stops,layout}) {
  const {sin, cos, abs, hypot, PI} = Math
  const {cyl,ball,leaf,cluster} = batch
  const chalk=0xffefd7, stone=0xd3b391, teal=0x1b5662, iron=0x243f51, gold=0xe2a448
  const {sign}=streetFurniture(kit,batch)
  const parcels = [], gardens = []
  let signs=0
  const cell = (x,z) => Math.floor((z+220)*4)*size+Math.floor((x+240)*4)
  const nearStop = (x,z,r) => stops.some(([,u,v]) => (x-u)**2+(z-v)**2 < (r+.72)**2)
  function occupied(x,z,r) {
    return reserved(x,z,r) || nearStop(x,z,r) ||
      (x>-65-r && x<76+r && z>-54-r && z<55+r) ||
      (z>60-r && z<102+r && x>-40-r && x<59+r) ||
      (abs(x+75)<15+r && abs(z+14.8)<r+1) ||
      abs(x)+r>239.5 || z-r < -219 || z+r > 259
  }
  function raster(x,z,w,d,a,paint) {
    const s=sin(a), c=cos(a), r=hypot(w,d)*.5+.26
    for(let j=Math.floor((z+220-r)*4);j<(z+220+r)*4;j++) {
      for(let i=Math.floor((x+240-r)*4);i<(x+240+r)*4;i++) {
        const u=(i+.5)/4-240-x, v=(j+.5)/4-220-z
        if(abs(u*c-v*s)<w/2 && abs(v*c+u*s)<d/2) paint(j*size+i)
      }
    }
  }
  function blockLot(x,z,w,d,a) {
    raster(x,z,w+.37,d+.37,a,k=>{mask[k]=0})
  }
  function parcel(x,z,w,d,a,main,kind) {
    const e=kit.frame(x,0,z,a)
    const bays=Math.max(2,Math.floor(w/2.26))
    const door=bays%2?0:w/(2*bays)
    const [fx,,fz]=e.p(door,0,d/2+.42)
    const sill=elevation(fx,fz)
    let low=sill,high=sill
    for(const u of [-w/2,w/2]) for(const v of [-d/2,d/2]) {
      const [X,,Z]=e.p(u,0,v), h=elevation(X,Z)
      low=Math.min(low,h);high=Math.max(high,h)
    }
    // Rows sit deeper in the slope so their steps stay out of the lane.
    const row=kind&4
    const y=Math.max(sill,high-(row?2.55:1.85))+.07
    blockLot(x,z,w,d,a)
    parcels.push({x,z,w,d,a,door,y,low,main,annex:kind===2,...(row && {row:kind})})
  }
  // The plan records every final footprint. Width faces the street and the
  // SVG rotation is the facade angle. Boxes without a kind are the old town.
  function plan() {
    const lots=layout.compose ? layout.compose({boxes,free,streetAt,reserved,occupied,elevation}) : boxes
    for(const [x,z,w,d,degrees,main,kind] of lots)
      if(kind) parcel(x,z,w,d,-degrees*PI/180,main,kind)
  }
  // Restore the same collision footprints and random sequence as the planner.
  if (layout.saved) {
    for (const lot of layout.saved.parcels) {
      parcels.push(lot)
      blockLot(lot.x,lot.z,lot.w,lot.d,lot.a)
    }
    layout.resume(layout.saved.seed)
  } else {
    plan()
    layout.regrade(parcels)
    // Foundations only need to reach the levelled plot.
    for (const lot of parcels) {
      const {p}=kit.frame(lot.x,0,lot.z,lot.a)
      lot.low=Math.min(...[-1,0,1].flatMap(u=>[-1,0,1].map(v=>{
        const [X,,Z]=p(u*lot.w/2,0,v*lot.d/2)
        return elevation(X,Z)
      })))
    }
    if (layout.capture) Object.assign(layout.capture,{parcels:parcels.slice(),seed:layout.seed()})
  }
  layout.parcels=parcels.slice()
  // Courtyards and paths belong to the ground itself, so they follow every
  // grade. An offline build outlines them here for the baked ground lines.
  const courts=layout.capture ? layout.capture.courts=document.createElement('canvas').getContext('2d') : null
  if (courts) {
    courts.canvas.width=courts.canvas.height=2*size
    courts.setTransform(8,0,0,8,1920,1760)
    courts.lineCap='round'
    outlineYards(courts,parcels)
  }
  paveYards({ctx,size,...layout})
  for(const lot of parcels) {
    const {x,z,w,d,a,door}=lot
    const {p}=kit.frame(x,0,z,a)
    courts?.save()
    courts?.translate(x,z);courts?.rotate(-a)
    const depth=d/2, width=w/2
    let access
    for(const skew of [0,.35,-.35,.74,-.74,1.4,-1.4]) {
      for(let v=.25;v<18;v+=.4) {
        const u=door+v*skew
        const [X,,Z]=p(u,0,depth+v)
        if(streetAt(X,Z)){
          const length=hypot(u-door,v)
          if(!access||length<access.length) access={u,v,length}
          break
        }
        if (!free(X,Z)) break
      }
    }
    const fore=Math.min(access?.v??2.3,4.6)
    // Continue the paving between adjacent side façades. Test the opposite
    // door-side edge too, so an open field never gets a dead-end strip.
    for (const side of [-1,1]) {
      const sideLot=parcels.find(other=>{
        const dx=other.x-x,dz=other.z-z
        const along=(dx*cos(a)-dz*sin(a))*side, offset=dx*sin(a)+dz*cos(a)
        const gap=along-width-other.w/2
        return gap>.4 && gap<4.3 && abs(offset)<depth && abs(sin(other.a-a))<.19
      })
      if(!sideLot)continue
      const gap=hypot(x-sideLot.x,z-sideLot.z)-width-sideLot.w/2
      const [X,,Z]=p(side*(width+gap/2),0,0)
      if(!free(X,Z)||reserved(X,Z,.7))continue
      courts?.fillRect(side*width+(side<0?-gap:0),-depth-.22,gap,d+fore+.22)
      raster(X,Z,gap,d,a,k=>{streets[k]=1})
    }
    courts?.fillRect(-width-.75,-depth-.6,w+1.5,d+fore+.6)
    if(access) {
      const {u,v}=access
      if (courts) {
        courts.lineWidth=1.8
        courts.beginPath();courts.moveTo(door,depth);courts.lineTo(u,depth+v);courts.stroke()
      }
      for(let t=0;t<1;t+=.25/access.length) {
        const [X,,Z]=p(door+(u-door)*t,0,depth+v*t)
        streets[cell(X,Z)]=1
      }
    }
    // Reserve space around the approach for pedestrians and small plantings.
    const [gx,,gz]=p(-width+.45,0,depth+1)
    if (fore>1.35 && !streetAt(gx,gz) && free(gx,gz) && !nearStop(gx,gz,1)) {
      gardens.push({lot,gx,gz,a,width:Math.min(2.55,width+door-1.25),fore})
    }
    courts?.restore()
    shade(x,z,w,d,-a)
    const [mx,,mz]=p(0,0,fore/2)
    raster(mx,mz,w+1.4,d+fore+.8,a,k=>{streets[k]=1})
  }
  // Solid steps down to the ground. A high door opens onto a landing instead,
  // with a flight along the wall towards the higher ground, clear of the lane.
  function stoop(lot,p,block) {
    const {w,d,a,y,door}=lot, front=d/2
    const ground=(u,v)=>{const [X,,Z]=p(u,0,v);return elevation(X,Z)}
    const slab=(u,v,wide,deep,top,foot)=>{
      const h=Math.max(.2,top-foot+.12)
      block(stone,u,top-y-.05-h/2,v,wide,h,deep)
      block(chalk,u,top-y-.025,v,wide+.05,.06,deep+.05)
    }
    const low=Math.min(ground(door-.8,front+.9),ground(door,front+.9),ground(door+.8,front+.9))
    // The flight that climbs with the lane is the shorter one.
    const sides=ground(door+1.8,front+.5)>ground(door-1.8,front+.5) ? [1,-1] : [-1,1]
    let best
    // Narrow houses take a steeper flight.
    if (y-low>.8) for (const [rise,run,reach] of [[.175,.3,.9],[.21,.25,1.75]]) for (const side of sides) {
      const steps=[]
      for (let k=1;k<13;k++) {
        const u=door+side*(.89-run/2+run*k), top=y-rise*k, foot=Math.min(ground(u,front+.1),ground(u,front+1.05))
        if (foot>=top-.03) break
        steps.push([u,top,foot])
      }
      const end=abs(door+side*(.9+run*steps.length))
      if (!best && steps.length<12 && end<w/2+reach) best={side,steps,run}
    }
    if (!best) {
      for (let i=0;i<6;i++) {
        const v=front+.5+i*.3, top=y-i*.165, foot=Math.min(ground(door-.8,v),ground(door,v),ground(door+.8,v))
        if (foot>=top-.02) break
        slab(door,v,1.8,.32,top,foot)
      }
      return
    }
    const {side,steps,run}=best, out=front+1.02
    slab(door,front+.54,1.74,1.08,y,low)
    for (const [u,top,foot] of steps) slab(u,front+.54,run+.02,1.04,top,foot)
    // An iron rail follows the landing and the flight.
    const posts=[[door-side*.8,front+.12,y],[door-side*.8,out,y],[door+side*.8,out,y]]
    if (steps.length) { const [u,top]=steps.at(-1); posts.push([u,out,top]) }
    posts.forEach(([u,v,top],i)=>{
      const [X,,Z]=p(u,0,v)
      cyl(X,top+.44,Z,.032,.92,iron)
      ball(gold,X,top+.93,Z,.055,.055,.055)
      if (!i) return
      const [q,r,t]=posts[i-1], [U,,V]=p(q,0,r)
      batch.rod([U,t+.86,V],[X,top+.86,Z],.028,iron)
      batch.rod([U,t+.45,V],[X,top+.45,Z],.018,iron)
    })
    lot.flight=side
  }
  function cellar({x,z,w,d,a,y,door,row},p) {
    for(const [side,span,depth] of [[0,w,d],[1,d,w],[2,w,d],[3,d,w]]) {
      if(row && (side===1 && row&8 || side===3 && row&16))continue
      const turn=side*PI/2, count=Math.max(1,Math.floor(span/2.6))
      for(let i=0;i<count;i++) {
        const along=((i+.5)/count-.5)*span, out=depth/2+.05
        const u=along*cos(turn)+out*sin(turn), v=out*cos(turn)-along*sin(turn)
        if(!side && abs(along-door)<2.7)continue
        const [X,,Z]=p(u*1.04,0,v*1.04)
        if(y-elevation(X,Z)<1.5)continue
        const q=kit.frame(...p(u,-.72,v),a+turn)
        q.block(chalk,0,0,0,.98,.62,.1)
        q.block(0x1c2830,0,0,.03,.74,.4,.1)
        for(const b of [-.24,0,.24])q.block(iron,b,0,.09,.035,.42,.035)
      }
    }
  }
  const bucket=({x,z})=>Math.floor(x/44)+16*Math.floor(z/44)
  kit.flush()
  kit.facades(layout.saved,layout.capture)
  // Every house draws its floors and colours from its own position, so moving
  // one lot leaves the rest of the town as it is.
  const seedAt=({x,z},salt)=>{
    let h=Math.imul(Math.round(x*50)+salt,73856093)^Math.imul(Math.round(z*50),19349663)
    h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39)
    return 1+((h^h>>>15)>>>0)%2147483645
  }
  const island=lot=>lot.row && lot.z>76 ? 1 : 0
  let previous
  for(const lot of parcels.sort((a,b)=>island(a)-island(b) || bucket(a)-bucket(b))) {
    if(previous!==undefined && bucket(lot)!==previous)kit.flush()
    previous=bucket(lot)
    layout.resume(seedAt(lot,0));kit.resume(seedAt(lot,977))
    const {x,z,w,d,a,y,door,low,main,annex,row}=lot
    const floors=main?3:island(lot)?1+Number(random()<.55):row?(z>-50?1:2)+Number(random()<(z>-50?.78:.45))+Number(random()<.16):annex?(random()<.48?1:2):w<4.5?1:2+Number(random()<.34)
    const {p,block}=kit.frame(x,y,z,a)
    block(stone,0,(low-y)/2-.22,0,w+.02,y-low+.6,d+.02)
    // A tall base is laid in raised courses, with a cellar window per bay.
    if(y-low>1.05) {
      for(let h=.62;h<y-low;h+=.52)block(0xc09e7a,0,-h,0,w+.09,.4,d+.09)
      cellar(lot,p)
    }
    lot.top=y+kit.house(x,y,z,w,d,floors,a,true,row)
    stoop(lot,p,block)
    if(!annex && random()<.48) {
      const u=-w/2+.28
      const [X,,Z]=p(u,0,d/2+.64)
      if(free(X,Z) && !nearStop(X,Z,1)) {
        const style=x<-85 && z>-35 ? 0 : z<-72 && x<0 ? 2 : x>93 ? 1 : signs%3
        sign(...p(u,2.31,d/2+.07),a,style)
        signs++
      }
    }
  }
  kit.flush()
  kit.facades()
  // A shared wall that stands clear above its neighbour gets windows too.
  for(const lot of parcels) for(const side of [1,-1]) {
    if(!(lot.row & (side>0 ? 8 : 16)))continue
    const {x,z,w,d,a,top}=lot
    const beside=parcels.filter(other=>{
      const dx=other.x-x, dz=other.z-z, along=(dx*cos(a)-dz*sin(a))*side, across=dx*sin(a)+dz*cos(a)
      return other!==lot && along>w/2 && along<w/2+other.w/2+1.5 && abs(across)<(d+other.d)/2-.6
    })
    const roof=Math.max(...beside.map(other=>other.top+1.9),-99)
    if(top-roof<2.1)continue
    const {p}=kit.frame(x,top-1.75,z,a), tint=[0x185a90,0x17686c,0x226a96,0x638e7b][Math.floor(abs(x*5+z))%4]
    for(const v of d>5.6 ? [-d*.23,d*.23] : [0]) {
      const wall=kit.frame(...p(side*w/2,0,v),a+side*PI/2).block
      wall(chalk,0,0,.02,1.06,1.5,.1)
      wall(0x26343d,0,0,.05,.82,1.26,.1)
      wall(chalk,0,0,.075,.06,1.26,.08);wall(chalk,0,.12,.075,.82,.06,.08)
      wall(chalk,0,-.8,.1,1.24,.13,.3)
      for(const s of [-1,1]){
        wall(tint,s*.76,0,.05,.42,1.42,.08)
        for(let k=-2;k<3;k++)wall(tint,s*.76,k*.25,.085,.34,.1,.06)
      }
    }
  }
  kit.flush()
  layout.resume(4107);kit.resume(1460751853)
  let lamps=0
  for(const {lot,gx,gz,a,width,fore} of gardens) {
    if(lot.flight===-1)continue
    if(width<.65 || !free(gx,gz))continue
    const length=Math.min(fore-1,2.3)
    const X=gx+sin(a)*(length-.36), Z=gz+cos(a)*(length-.36)
    if(nearStop(X,Z,1) || !free(X,Z) || reserved(X,Z,.7))continue
    const y=elevation(X,Z)
    if(abs(y-elevation(gx,gz))>.65)continue
    const {block,p}=kit.frame(X,y,Z,a)
    if(random()<.35) {
      cyl(X,y+.25,Z,.32,.75,0xb45433)
      cyl(X,y+.58,Z,.36,.11,0xe59456)
      leaf(0x35804a,X,y+.78,Z,.51,.46,.47)
      cluster('pink',X,y+.94,Z,1.22,.89,a)
      blockLot(X,Z,.58,.58,a)
    } else {
      const [u,,v]=p(width/2,0,0)
      if(!free(u,v) || nearStop(u,v,1)) continue
      const foot=Math.min(...[-.1,width/2,width+.1].flatMap(q=>[-.2,.2].map(o=>{const [m,,n]=p(q,0,o);return elevation(m,n)})))
      const deep=Math.max(1,.62+y-foot)
      block(stone,width/2,.5-deep/2,0,width+.15,deep,.42)
      block(chalk,width/2,.51,0,width+.23,.14,.49)
      block(0x4a3626,width/2,.6,0,width-.06,.05,.36)
      // Rounded box plants with flowers spilling over the front edge.
      const clumps=Math.max(2,Math.round(width/.46)), bloom=random()<.6?'rose':'pink'
      for(let i=0;i<clumps;i++) {
        const r=.25+.06*random(), [U,V,W]=p((i+.5)*width/clumps,.74+.05*random(),.04*(random()-.5))
        leaf([0x3f7f42,0x568f45,0x35733f][i%3],U,V,W,r,r*.86,r)
        cluster(bloom,...p((i+.5)*width/clumps,.8,.13),.5,.42,a)
      }
      blockLot(u,v,width,.45,a)
      if(random()<.39) {
        lamps++
        if(batch.obj.detail){batch.obj.detail.post(X,y,Z,3.24);continue}
        cyl(X,y+1.56,Z,.063,3.08,iron)
        cyl(X,y+.65,Z,.12,1.05,teal)
        for(const h of [1.21,2.64,3.14])cyl(X,y+h,Z,.14,.07,gold)
        ball(lampGlass(0xffedac),X,y+2.91,Z,.176,.27,.176)
        cyl(X,y+3.17,Z,.21,.09,iron)
      }
    }
  }
  return {signs,houses:parcels.length, infill:parcels.filter(lot=>lot.annex).length, rows:parcels.filter(lot=>lot.row).length, courts:gardens.length, lamps}
}
