import { vineyard } from './assets/vegetation/vines.js'
import { shoreProps } from './assets/shore.js'
import { riverDistance } from './river.js'

// Seasonal planting and the public spaces between the private plots.
// Sample the same crops and shoreline as the terrain rather than placing
// another set of polygons over the map.
export function landscape({kit, batch, crops, size, pixels, tree, free, mask,
  random, elevation, streetAt, reserved, stops, shade, stats}) {
  const {cyl,rod,leaf,cluster}=batch
  const {sin,cos,PI,abs,hypot}=Math
  const wood=0x714433, cedar=0xbb7750, teal=0x147381, ochre=0xe09b46
  const index=(x,z)=>Math.floor(4*(z+220))*size+Math.floor(4*(x+240))
  const safe=(x,z,r)=>free(x,z)&&!streetAt(x,z)&&!reserved(x,z,r)&&
    !stops.some(([,u,v])=>hypot(x-u,z-v)<r+1.6)
  function exclude(x,z,r) {
    const n=Math.ceil(r*4)
    for(let i=-n;i<=n;i++) for(let j=-n;j<=n;j++)
      if(i*i+j*j<=16*r*r)mask[index(x,z)+i+j*size]=0
  }

  // Ripe fruit under the trees, and a picker's ladder against a few of them.
  let drop=7717, picked=0
  const fall=()=>(drop=drop*16807%2147483647)/2147483647
  function windfall(x,z) {
    for(let i=0;i<3;i++) {
      const a=fall()*2*PI, r=.7+fall()*1.1, u=x+r*cos(a), v=z+r*sin(a)
      if(fall()<.4 && safe(u,v,.2))batch.ball(0xf0b51c,u,elevation(u,v)+.05,v,.085,.075,.075)
    }
    if(picked++%13!==6 || !safe(x,z+1.2,.4))return
    const foot=elevation(x,z+1.15), top=elevation(x,z)+2.3
    for(const s of [-1,1])rod([x+s*.27,foot-.1,z+1.15],[x+s*.2,top,z+.3],.035,cedar)
    for(let t=.14;t<.95;t+=.14)rod([x-.26,foot+t*(top-foot),z+1.15-.85*t],[x+.26,foot+t*(top-foot),z+1.15-.85*t],.024,wood)
    const [u,v]=[x+.95,z+1.3], y=elevation(u,v)
    if(!safe(u,v,.3))return
    cyl(u,y+.16,v,.27,.36,cedar)
    for(let i=0;i<6;i++)batch.ball(0xf0b51c,u+.13*cos(i*1.05),y+.36+.03*(i%2),v+.13*sin(i*1.05),.09,.085,.085)
    exclude(u,v,.3)
  }

  const {vine}=vineyard(batch), lavender=[]
  let vines=0
  // A single trellised row can be cut by a road, station or orchard.
  for(let i=-325;i<-99;i+=2.5) {
    let last
    for(let z=-175;z<-28;z+=1.2) {
      const x=i-.48*z
      const crop=crops[index(x,z)]
      if(x < -237 || (crop!==1 && crop!==2) || !safe(x,z,.45)) {
        last=null
        continue
      }
      const y=elevation(x,z)
      if (crop===1) {
        // Two plants to a step close the row into a hedge.
        const turn=6.28*random(), size=.98+.30*random()
        for(const s of [-1,1]) {
          const u=x-.144*s+.10*Math.sin(turn*3+s), v=z+.3*s
          lavender.push([u,elevation(u,v)-.03,v,size*(1+.09*Math.sin(turn*5+2*s)),turn+2.1*s])
        }
      } else {
        const k=last ? last.k+1 : 0
        if(k%4===0) {
          cyl(x,y+.67,z,.071,1.67,cedar)
          exclude(x,z,.27)
        }
        if(last) rod(last.p,[x,y+1.03,z],.048,wood)
        last={p:[x,y+1.03,z],k}
        vine(x,y,z,-.45,k)
        vines++
      }
    }
  }
  stats.vines=vines
  stats.lavender=lavender.length
  for(let z=-94;z<-22;z+=4.65)for(let x=-164;x<-46;x+=4.65) {
    if(crops[index(x,z)]!==3)continue
    tree('lemon',x,z,.89+random()*.18)
    windfall(x,z)
  }

  // Broken tree lines deliberately keep the coast, theatre audience sight
  // lines and maintenance strips beside the railway open.
  for(let i=0;i<520;i++) {
    const x=random()*466-233,z=random()*430-214
    if(!free(x,z) || crops[index(x,z)] || (x<-145 && z>70 && z<190))continue
    const forest = z<-181 || x>76 && z<-106 || x<-185 && z<0
    const kind=forest?'oak':random()<.4?'cherry':random()<.6?'cypress':'oak'
    for(let j=0;j<(forest?8:3);j++) {
      const u=x+random()*12-6, v=z+random()*12-6
      if(v<-217 || abs(u)>237 || crops[index(u,v)] || !safe(u,v,1.4))continue
      tree(kind,u,v,(forest?1.13:.72)+random()*.51)
    }
  }
  // In the town, a pair of cypresses marks the edge of a garden court.
  for(let i=0;i<2200;i++) {
    const x=random()*450-225,z=random()*340-163
    if(!safe(x,z,1.5) || crops[index(x,z)] || !streetAt(x+2.1,z))continue
    tree(random()<.69?'cypress':'cherry', x,z,.86+random()*.37)
  }

  // Reuse the chiselled stone profile from the original lighthouse. Group
  // runs into small batches and keep the water inlets and piers accessible.
  const sea=(x,z)=>!pixels[index(x,z)*4+3]
  let rocks=0
  for(let z=10;z<248;z+=1.6)for(let x=-237;x<237;x+=1.6) {
    if(!sea(x,z) || (x>-74&&x<80&&z<60) || (x<-145&&z>73&&z<176))continue
    for(const [dx,dz] of [[1.66,0],[-1.66,0],[0,1.66],[0,-1.66]]) {
      const u=x+dx,v=z+dz
      if (sea(u,v) || !safe(u,v,1.8))continue
      const top=elevation(u,v), promontory=top>1.4
      if (!promontory && random()<.46) break
      const radius=(promontory?1.5:.86)*(.7+random()*.62)
      const h=promontory?(top+1.51)*(.77+random()*.36):.61+random()*1.22
      kit.rock(x,-1.31,z,radius,h/radius,random()*PI)
      if(++rocks%45===0)kit.flush()
      if(promontory || random()<.22) {
        const X=x-dx*1.33,Z=z-dz*1.33
        kit.rock(X,-1.26,Z,1.1+random()*.6,.62+random()*.53,random()*PI)
      }
      // Finish the bank with small stones instead of another large boulder.
      for(let n=0;n<2;n++) {
        const small=.2+random()*.36
        kit.rock(x-dx*(.25+random()*.55)+(random()-.5)*1.3,-.2,z-dz*(.25+random()*.55)+(random()-.5)*1.3,small,.75+random()*.45,random()*PI)
      }
      if(random()<.35) {
        leaf(0x557941,u,top+.14,v,.87,.52,.71)
        cluster('rose',u,top+.56,v,1.41,1.25,0,random()*PI,-1.4)
      }
      break
    }
  }
  kit.flush()
  stats.shoreRocks=rocks

  const {sunshade,stall,ruin}=shoreProps(kit,batch,elevation,exclude,shade,random)
  let beach=0
  for(let z=87;z<=167;z+=6.1) {
    for(let x=-203;x<-157;x+=.5) {
      if(crops[index(x,z)]!==4 || !safe(x,z,2.3) || !free(x+2,z) || !free(x-2,z)) continue
      sunshade(x,z,PI/2-(z-125)*.022,[teal,0xda583f,0x3277a9,ochre][beach%4])
      beach++
      break
    }
  }
  stats.parasols=beach
  // Arcades at the fish market, on the ceramics road and beside the harbour.
  let stalls=0
  for(const [x,z,k] of [[-142,0,0],[-178,5,0],[152,-17,1],[138,144,1],[-108,13,2]]) {
    for(let j=0;j<3;j++) {
      let spot
      for(let i=0;i<400;i++) {
        const X=x+random()*29-14.5, Z=z+random()*23-11.5
        if(!safe(X,Z,2) || abs(elevation(X,Z)-elevation(X+1,Z+1))>.17)continue
        const a=random()*PI*2
        const {p}=kit.frame(X,0,Z,a)
        const [fx,,fz]=p(0,0,2.44)
        if(!streetAt(fx,fz)) continue
        if([[-1.82,1.1],[1.82,1.1],[-1.82,-1.1],[1.82,-1.1],[0,-1.2],[0,1.1]].every(([u,v])=>{
          const [U,,V]=p(u,0,v)
          return safe(U,V,.4)
        })) { spot=[X,Z,a,k]; break }
      }
      if(spot && stall(...spot)!==false) stalls++
    }
  }
  stats.stalls=stalls
  for(const [x,z,a] of [[-175,36.14,1.66],[-170,37.57,1.68],[-149,17.25,-.5],
    [-170,14.8,.92],[-119,66.68,.72],[130.1,161,0],[131.94,170.1,0]]) {
    kit.crate(x,.12,z,a,true)
    kit.lobsterPot(x+sin(a)*1.25,.1,z+cos(a)*1.25,a)
  }
  // Low island walls and flowering windbreaks tie the bath terraces
  // into the slope. Leave the southern lips and the connecting walk open.
  for(const [x,z,r] of [[172,-88,5],[184,-80,4],[174,-70,3.6]]) {
    for(let j=-7;j<=7;j++) {
      const a=j*.2,X=x+sin(a)*(r+2.3),Z=z-cos(a)*(r+2.3)
      if(!safe(X,Z,.7))continue
      const h=elevation(X,Z), scale=.75+random()*.45
      kit.rock(X,h-.14,Z,scale,.7+random()*.57,a)
      leaf(0x427344,X,h+.77,Z,.93,.68,.84)
      cluster(j%2?'pink':'rose',X,h+1,Z+.58,1.72,1.16,-a)
      if(j%4===0)tree(j?'cherry':'cypress',X,Z-1.3,1.16)
      exclude(X,Z,.77)
    }
  }
  // The shelf below the cross-valley path is a rocky creek bank.
  for(let i=0;i<38;i++) {
    const x=121+i*.68,z=-92.6-.087*(x-121)+.32*sin(i)
    if(riverDistance(x,z)<2.5 || streetAt(x,z))continue
    const h=elevation(x,z)
    kit.rock(x,h-1.65,z,1.34,1.6+random()*.59,.6*i)
    if(i%2) {
      leaf(0x41673b,x,h+.92,z,1.52,.85,1.23)
      cluster('grove',x,h+1.03,z+.75,3.4,2.51,0)
    }
    exclude(x,z,.83)
  }
  kit.flush()
  // The upper portions of columns break the surface in the sunken quarter.
  for(const [x,z,a] of [[-80,215,.41],[-64,219,.41],[-90,234,-.29],[-54,232,-.29]]) {
    ruin(x,z,a)
  }
  kit.flush()
  return {lavender}
}
