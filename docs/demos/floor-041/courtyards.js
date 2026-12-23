import { streetFurniture } from './assets/street/courts.js'

// Round squares of the landmarks: [x, z, radius]. paving.js lays the pattern.
export const squares = [[162,33,14.6],[167,124,10.9],[-10,193,8.4],[-4,-179,9.2],[204,49,9.7],[-155,-157,7]]

// Clear the plan's colours under each square. Painting onto the original coast
// canvas keeps the hillside grade and leaves holes in the coast transparent.
export function dressSquares(ctx) {
  ctx.save()
  ctx.globalCompositeOperation='source-atop'
  ctx.fillStyle='#c9b592'
  for(const [x,z,r] of squares) {
    ctx.beginPath()
    ctx.arc(x,z,r,0,Math.PI*2)
    ctx.fill()
  }
  ctx.restore()
}

export function addCourts({kit,batch,free,streetAt,elevation,reserved,crops,size,ctx,mask,stops,shade,stats,pixels}) {
  const {court}=streetFurniture(kit,batch)
  const {sin,cos,abs,PI,hypot}=Math
  const index=(x,z)=>Math.floor((z+220)*4)*size+Math.floor((x+240)*4)
  const sites=[]
  const counts=[0,0,0]
  let seed=127
  const dice=()=> (seed=seed*16807%2147483647)/2147483647
  // Only use empty, nearly level lots beside an existing walk. Exclude
  // existing steps, crops, piers and the protected approaches to landmarks.
  function vacant(x,z) {
    return free(x,z)&&!streetAt(x,z)&&!crops[index(x,z)]
  }
  function place(x,z,a) {
    const y=elevation(x,z)
    const {p}=kit.frame(x,y,z,a)
    for(let i=-5;i<=5;i++)for(let j=-3;j<=3;j++) {
      const [u,,v]=p(i*.48,0,j*.4)
      if(!vacant(u,v)||abs(elevation(u,v)-y)>.102) return false
    }
    for(let i=-3;i<=3;i++){
      for(let j=0;j<=6;j++){
        const [u,,v]=p(i*.54,0,1.28+j*.47)
        if(!free(u,v)||crops[index(u,v)]||reserved(u,v,.32))return false
      }
    }
    const kind=sites.length%3
    court(x,y,z,a,kind)
    ctx.save()
    ctx.globalCompositeOperation='source-atop'
    ctx.translate(x,z)
    ctx.rotate(-a)
    ctx.fillStyle='#bf9975'
    ctx.fillRect(-2.51,-1.11,5.02,4.54)
    ctx.fillStyle='#ecd7b3'
    ctx.fillRect(-2.31,-.93,4.62,4.16)
    ctx.fillStyle='#55797d'
    ctx.fillRect(-2.12,1.05,4.24,.32)
    for(let i=-2;i<=2;i++) {
      ctx.fillStyle='#dfb565'
      ctx.fillRect(i*.87-.16,.96,.32,.49)
    }
    ctx.restore()
    // The floor of the seat stops at the kerb.
    ctx.fillStyle='rgb(207,191,165)'
    for(let j=-15;j<=15;j++)for(let i=-15;i<=15;i++) {
      const u=(Math.floor((x+i/4)*4)+.5)/4,v=(Math.floor((z+j/4)*4)+.5)/4
      if(streetAt(u,v))ctx.fillRect(u-.135,v-.135,.27,.27)
    }
    shade(x,z,3.96,1.55,-a)
    // Rasterise the seat alone. The apron is available to players and NPCs.
    for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++) {
      const dx=i/4,dz=j/4
      if(abs(dx*cos(a)-dz*sin(a))<2.17 && abs(dx*sin(a)+dz*cos(a))<.96)
        mask[index(x+dx,z+dz)]=0
    }
    counts[kind]++
    sites.push([x,z])
    return true
  }
  for(let n=0;n<12500 && sites.length<54;n++) {
    const x=dice()*422-211,z=dice()*333-166
    if((x>-71&&x<80&&z>-58&&z<59) || (abs(x)<62&&z>56&&z<107)
        || (x>98&&z<-56) || !vacant(x,z) || reserved(x,z,3.36)
        || sites.some(([u,v])=>hypot(u-x,v-z)<28)
        || stops.some(([,u,v])=>hypot(u-x,v-z)<5.3))continue
    for(let i=0;i<16;i++){
      const a=i*PI/8
      if(!streetAt(x+3.52*sin(a),z+3.52*cos(a)))continue
      if(place(x,z,a))break
    }
  }
  stats.arbours=counts[0]
  stats.fountains=counts[1]
  stats.benches=counts[2]

  // Low drifts of herbs follow road bends. Leave the whole walking raster
  // intact and avoid water, house aprons and the line of each crossing.
  const {leaf,cluster}=batch
  const grass=(x,z)=>{
    const i=index(x,z)
    return pixels[4*i+1]>pixels[4*i]+12 && vacant(x,z)
  }
  let beds=0
  for(let u=-222;u<220;u+=4)for(let v=-187;v<186;v+=4) {
    const x=u+4*dice(), z=v+4*dice()
    if((x>-67&&x<77&&z>-54&&z<56) || (abs(x)<62&&z>56&&z<105)
       || !grass(x,z) || reserved(x,z,.64) || dice()<.42)continue
    let nx=0,nz=0
    for(let j=0;j<8;j++) {
      const dx=cos(j*PI/4), dz=sin(j*PI/4)
      if(!streetAt(x+dx*1.67,z+dz*1.67))continue
      nx+=dx
      nz+=dz
    }
    if(hypot(nx,nz)<.9)continue
    const a=Math.atan2(nx,nz)
    // A broken edge, with occasional pale stone and flowering thyme.
    const tint=x<-55?'lemon':z>75?'rose':'pink'
    const n=2+Math.floor(5*dice())
    for(let i=0;i<n;i++) {
      const d=(i-n*.5)*.49, lateral=(dice()-.5)*.46
      const X=x+cos(a)*d+sin(a)*lateral, Z=z-sin(a)*d+cos(a)*lateral
      if(!grass(X,Z)||streetAt(X+.43*sin(a),Z+.43*cos(a))||reserved(X,Z,.49))continue
      const y=elevation(X,Z), r=.23+dice()*.24
      leaf(i%2?0x709442:0x517d38,X,y+.042,Z,r*1.29,r*.65,r,0,a)
      if(i%3===1) {
        // The spray is a shallow dome. Laid on its back it covers the leaves.
        cluster(tint,X,y+r*.55,Z,r*2.5,r*2.2,0,a+1.4*dice()-.7,-1.4)
      }
      if(i%4===0)leaf(0xc8ae8c,X+.21*sin(a),y+.033,Z+.21*cos(a),.29,.132,.167,0,a)
      beds++
    }
  }
  stats.vergePlants=beds
}
