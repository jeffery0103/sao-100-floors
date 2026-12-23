import { lampGlass } from './materials/palette.js'
import { awning } from './architecture/craft.js'
import { turned, finishAs } from './profiles.js'

const panels=[0,2,4].map(seed=>awning(1.68,.51,.16,-Math.PI/12,seed))
const jug = turned([[0,0],[.078,0],[.109,.057],[.132,.17],[.116,.26],[.069,.313],
  [.048,.327],[.047,.408],[.063,.42],[.063,.44],[.048,.44],[.036,.42],[.036,.315]],18)


finishAs(jug,5)

// Public-space props are independent of the parcel search and may be
// placed in a street, in a garden or on the asset viewer's turntable.
const level=()=>0
const ignore=()=>{}
export function shoreProps(kit,batch,elevation=level,exclude=ignore,shade=ignore,random=kit.rand) {
  const {cyl,ball,box}=batch
  const {PI}=Math
  const wood=0x714433, cedar=0xbb7750, teal=0x147381, cream=0xffefcf, ochre=0xe09b46, iron=0x213540
  function sunshade(x,z,a,col) {
    const y=elevation(x,z)
    const {block,p}=kit.frame(x,y,z,a)
    cyl(x,y+1.31,z,.054,2.62,wood)
    ball(ochre,x,y+2.68,z,.11,.13,.11)
    for(let k=0;k<12;k++) {
      const az=a+k*PI/6
      const side=kit.frame(x,y,z,az)
      const tint=k%2?col:cream
      batch.obj(panels[k%3],tint,x,y+2.385,z,1,1,1,0,az)
      batch.rod(p(0,2.584,0),side.p(.428,2.112,1.61),.016,wood)
    }
    exclude(x,z,.29)
    for(const side of [-1,1]) {
      const u=side*.9
      block(cedar,u,.22,0,.72,.17,1.73)
      block(cream,u,.34,.28,.71,.09,1.24)
      // The raised canvas follows the lounger, including its brass hinges.
      for(const du of [-.327,.327]) {
        batch.rod(p(u+du,.29,-.24),p(u+du,.666,-.91),.032,wood)
        ball(ochre,...p(u+du,.3,-.262),.053,.053,.053)
      }
      const slope=kit.frame(x,y,z,a+PI/2)
      for(let j=-3;j<=3;j++) {
        const w=u+j*.1
        // Form the slope in the lounger frame before rotating it onto the beach.
        const stripe=j%2?cream:col
        slope.block(stripe,.598,.527,w,.736,.078,.1,.496)
      }
      for(const v of [.536,.85])block(col,u,.392,v,.714,.016,.036)
      block(col,u,.403,.687,.714,.032,.19)
      for(const v of [-.64,.64])block(wood,u,.08,v,.64,.19,.1)
      const [X,,Z]=p(u,0,0)
      exclude(X,Z,.51)
    }
    cyl(x,y+.505,z,.374,.068,cedar)
    cyl(x,y+.546,z,.356,.02,cream)
    for(const s of [-1,1]) {
      cyl(...p(s*.206,.65,.073),.068,.198,0x1b818d)
      cyl(...p(s*.206,.741,.073),.071,.033,ochre)
      batch.rod(p(s*.206,.732,.073),p(s*.246,.845,.068),.008,cream)
    }
    shade(x,z,2.56,1.88,-a)
  }
  function stall(x,z,a,kind) {
    // On a slope the stall stands level on a stone footing.
    const foot=kit.frame(x,0,z,a), corners=[-1.7,1.7].flatMap(u=>[-.9,.9].map(v=>{const [X,,Z]=foot.p(u,0,v);return elevation(X,Z)}))
    const y=Math.max(elevation(x,z),...corners)-.02, drop=y-Math.min(...corners), {block,p}=kit.frame(x,y,z,a)
    if(drop>.75) return false
    if(drop>.12) block(0xcbb28a,0,-drop/2-.12,0,3.7,drop+.24,2.05)
    const col=[0xc34e3e,teal,0x2c6390][kind]
    block(wood,0,.04,0,3.5,.33,1.84)
    block(cedar,0,.55,.45,3.12,.86,.69)
    block(cream,0,1,.45,3.29,.09,.77)
    for(const side of [-1,1]) for(const v of [-.65,.65]) {
      block(wood,side*1.52,1.38,v,.1,2.83,.1)
      block(ochre,side*1.52,2.21,v,.14,.18,.14)
    }
    for(let i=-4;i<=4;i++) {
      const tint=i%2?col:cream
      block(tint,i*.413,2.73+.018*Math.sin(i*11),0,.42,.127,2.4,.015*Math.sin(i*3))
      block(tint,i*.413,2.57,1.18,.416,.29+.05*Math.sin(i*7),.083)
      if(kind===1) {
        batch.obj(jug,i%2?cream:col,...p(i*.322,1.045,.45),1,1,1)
        cyl(...p(i*.322,1.215,.45),.133,.036,ochre)
      } else if(kind===2) {
        // The pottery road sells jugs, the dock stalls sell fish or scallops.
        const u=i*.322
        for(let k=-2;k<=2;k++)
          box(k%2?0xffac86:0xffd5ab,...p(u+.042*k,1.075,.4),.049,.061,.247,0,.22*k+a)
        ball(0xffeed5,...p(u,1.089,.31),.106,.046,.073)
      } else {
        const tint=i%2?0x43859a:0x9abace, u=i*.31
        ball(tint,...p(u,1.13,.5),.111,.086,.271,0,a)
        for(const s of [-1,1])ball(tint,...p(u+s*.045,1.098,.211),.044,.035,.093,0,a-s*.64)
        ball(iron,...p(u,1.19,.64),.022,.021,.022)
      }
    }
    for(const u of [-1.43,1.43])ball(lampGlass(0xffdb86),...p(u,2.17,1),.14,.24,.14)
    shade(x,z,3.6,2,-a)
    for(const u of [-1.25,-.45,.45,1.25]) {
      const [X,,Z]=p(u,0,.08)
      exclude(X,Z,1.01)
    }
  }
  function ruin(x,z,a) {
    const {p,block}=kit.frame(x,-1.11,z,a)
    for(let j=0;j<4;j++) {
      const u=j*3.8-5.7,h=j<2?3.88:.6+random()*2.3
      cyl(...p(u,h/2,-3.7),.49,h+.61,0xc0b398)
      cyl(...p(u,h,-3.7),.58,.26,cream)
      block(0xa99e82,u,h+.2,-3.7,1.28,.2,1.26)
      kit.rock(...p(u,-.27,-3.7),1.32,.69,random()*PI)
    }
    block(0xe9d7ac,-3.8,4.41,-3.7,5.34,.5,1.2)
    block(teal,-3.8,4.61,-3.7,5.44,.11,1.25)
  }
  return {sunshade,stall,ruin}
}

export function boardwalks(kit,{box,cyl,ball,rod},elevation=level,decks=[]) {
  const wood = 0x89503b, iron = 0x234656, brass = 0xe6a345, ivory = 0xffefd1
  function deck([x,z,endX,endZ], pier=false) {
    const len = Math.hypot(endX-x,endZ-z)
    const dx = (endX-x)/len, dz = (endZ-z)/len
    const a = Math.atan2(-dz,dx)
    const {p,block} = kit.frame(x,0,z,a)
    const cable = !pier && (x === -88 || x === 60)
    const half = pier ? 1.45 : 2.22
    const h0 = elevation(x,z), h1 = elevation(endX,endZ)
    const arch = pier ? 0 : Math.min(1.95,len*.043)
    function height(s) {
      const t = Math.min(1,Math.max(0,s/len))
      return .09+h0+(h1-h0)*t+arch*4*t*(1-t)
    }
    decks.push({x,z,dx,dz,len,half,height})
    const n = Math.ceil(len/.48), step = len/n
    const planks = [0xc28557,0xd29a6b,0xbd8658,0xe0ad7b,0xd29a6b]
    for(let i=0;i<n;i++) {
      const s=(i+.5)*step, h=height(s)
      const slope = Math.atan2(height(s+step/2)-height(s-step/2),step)
      const wear=Math.sin(31*i+x+z)
      block(planks[i%5],s,h-.105+.007*wear,.025*wear,step/Math.cos(slope)-.013,.21,2*half+.036*Math.cos(i*7),slope)
    }
    const count = Math.ceil(len/2.8)
    for(const side of [-1,1]) {
      const edge=side*(half-.13)
      for(let i=0;i<=count;i++) {
        const s=len*i/count, h=height(s), next=len*(i+1)/count
        const mount = i===0 || i===count
        if(i<count) {
          const h2=height(next)
          block(wood,(s+next)/2,(h+h2)/2-.27,edge,next-s+.09,.36,.3,Math.atan2(h2-h,next-s))
          if(!pier) for(const k of [.5,1.04])
            rod(p(s,h+k,edge),p(next,h2+k,edge),k===.5?.032:.065,k===.5?iron:wood)
        }
        if(pier && i%2 && !mount) continue
        if((!cable && i%3===0) || mount || pier) {
          const foot=z<0?h-2.3:-1.8
          cyl(...p(s,(h+foot)/2,edge),.23,h-foot,wood)
          cyl(...p(s,h-.42,edge),.255,.12,iron)
        }
        const post=pier?.42:mount?1.48:1.12
        block(iron,s,h+post/2,edge,.17,post,.17)
        block(brass,s,h+post,edge,.21,.08,.21)
        if(mount && !pier) {
          ball(ivory,...p(s,h+1.72,edge),.17,.24,.17)
          cyl(...p(s,h+1.96,edge),.22,.075,iron)
        }
      }
      if(cable) {
        for(const t of [.16,.84]) {
          const h=height(len*t)
          block(iron,len*t,(h+6.5)/2,edge,.48,h+10,.48)
          for(const v of [-.37,5.8,8.05]) block(brass,len*t,h+v,edge,.62,.18,.62)
          ball(brass,...p(len*t,h+8.4,edge),.25,.31,.25)
          if(side===1) block(iron,len*t,h+6,0,.38,.48,half*2+.36)
        }
        const point=t=>p(t*len,height(t*len)+(t<.16 || t>.84 ?
          1.1+Math.min(t,1-t)*43 : 1.96+6.02*((t-.5)/.34)**2),edge)
        for(let i=0;i<50;i++) {
          rod(point(i/50),point((i+1)/50),.092,iron)
          if(i>8 && i<42 && !(i%2))
            rod(point(i/50),p(len*i/50,height(len*i/50),edge),.038,brass)
        }
      }
    }
  }
  function villa(x,z,sign) {
    // Stagger weathered decking over two bearers. Leave the landing clear.
    const timber=[0x835036,0x985f40,0x714331,0xa37350,0x80523d]
    for(let i=0;i<19;i++){
      const u=x-sign*.35+(i-9)*.281
      box(timber[i*3%5],u,.103+.006*Math.sin(i*7),z+.023*Math.cos(i*3),.269,.12,4.63+.054*Math.sin(i))
    }
    for(const side of [-1,1]){
      box(0x573a2b,x-sign*.35,-.105,z+side*1.99,5.39,.31,.21)
      const u=x-sign*2.86
      rod([x-sign*1.85,-1.22,z+side*2],[u,-.18,z+side*2],.105,wood)
      for(const v of [u,x-sign*1.78,x+sign*1.93]){
        cyl(v,.43,z+side*2.16,.092,1.1,wood)
        for(let j=0;j<3;j++) cyl(v,.74+j*.052,z+side*2.16,.105,.046,0xc19663)
      }
      const tie=t=>[u+sign*t*1.08,.81-.17*Math.sin(Math.PI*t),z+side*2.16]
      for(let j=0;j<5;j++) rod(tie(j/5),tie((j+1)/5),.033,0xb38c5e)
    }
    for(const off of [-1,1]) for(const end of [-1,1]) {
      cyl(x+off*1.85,-.83,z+end*2,.19,2.1,wood)
      cyl(x+off*1.85,-.35,z+end*2,.21,.15,iron)
      cyl(x+off*1.85,-1.56,z+end*2,.197,.64,0x403c2c)
      rod([x+off*1.85,-1.31,z+end*2],[x+off*.74,-.19,z+end*2],.099,0x714331)
    }
    kit.house(x,.18,z,3.55,3.6,1,-sign*Math.PI/2,true)
  }
  return {deck,villa}
}
