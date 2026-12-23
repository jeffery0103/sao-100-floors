import { lampGlass } from '../materials/palette.js'
import { Shape, ExtrudeGeometry } from '../../three.module.min.js'
import { turned } from '../profiles.js'

const chalk=0xfff2d8, sand=0xd4b48c, blue=0x195779, sea=0x24858a
const iron=0x17374c, gold=0xe2a648, cedar=0xaf633b, oak=0x74422d
const bowl=turned([[0,0],[.46,0],[.52,.12],[.72,.2],[.83,.36],[.86,.46],
  [.84,.5],[.76,.5],[.71,.37],[.51,.27],[0,.26]],32)
const urn=turned([[0,0],[.16,0],[.19,.06],[.265,.32],[.27,.4],[.22,.51],
  [.155,.575],[.143,.65],[.18,.673],[.18,.716],[.14,.716],[.14,.65],[0,.63]],16)

// The silhouettes are cut from one brass sheet. In the scene the sign
// hangs perpendicular to the wall and can be read from either approach.
function cutout(points) {
  const path=new Shape()
  path.moveTo(...points[0])
  for(const pt of points.slice(1))path.lineTo(...pt)
  path.closePath()
  const g=new ExtrudeGeometry(path,{depth:.132,bevelThickness:.006,bevelSize:.007,bevelSegments:1})
  g.translate(0,0,-.066)
  g.userData.smoothFinish=true
  g.userData.workshop=11
  return g
}
const fish=cutout([[-.32,.135],[-.145,.039],[-.06,.096],[-.028,.174],[.06,.131],
  [.164,.11],[.288,.045],[.32,.006],[.256,-.068],[.125,-.116],
  [.044,-.124],[-.012,-.184],[-.048,-.113],[-.157,-.04],[-.32,-.134],[-.278,0]])
const pitcher=cutout([[-.14,.215],[.14,.215],[.14,.176],[.087,.162],[.083,.092],
  [.158,.022],[.166,-.062],[.125,-.16],[.063,-.202],[.087,-.235],
  [-.087,-.235],[-.063,-.202],[-.125,-.16],[-.166,-.062],[-.158,.022],
  [-.083,.092],[-.087,.162],[-.14,.176]])

// Local +Z faces the pedestrian approach. Posts and beds occupy a narrow
// strip along the back so that the paved space in front stays traversable.
export function streetFurniture({frame,jets},{obj,ball,cyl,rod,cluster,leaf}) {
  function sign(x,y,z,a,style) {
    const {p,block}=frame(x,y,z,a)
    const color=[blue,sea,0x983b31][style]
    block(iron,0,.13,.021,.13,.72,.15)
    block(iron,0,.36,.59,.066,.08,1.26)
    rod(p(0,.04,.07),p(0,.35,.52),.029,iron)
    ball(gold,...p(0,.36,1.2),.069,.069,.069)
    for(const v of [.45,1.01])block(iron,0,.22,v,.036,.27,.036)
    block(0x643b28,0,-.24,.73,.086,.744,.883)
    block(color,0,-.24,.73,.105,.662,.798)
    const relief=(u,v,w,h,tilt=0,tint=gold)=>ball(tint,...p(0,v,u),.078,h,w,tilt,a)
    if(style===0) {
      obj(fish,0xb4dedb,...p(0,-.24,.73),1,1,1,0,a-Math.PI/2)
      relief(.968,-.214,.025,.025,0,iron)
      block(chalk,0,-.24,.844,.141,.157,.014)
    } else if(style===1) {
      obj(pitcher,0xe8945e,...p(0,-.24,.73),1,1,1,0,a-Math.PI/2)
      block(chalk,0,-.26,.73,.141,.044,.304)
      for(const s of [-1,1]) {
        for(const face of [-.06,.06]) {
          const edge=t=>p(face,-.197+.093*Math.cos(t),.73+s*(.098+.108*Math.sin(t)))
          for(let i=0;i<5;i++)rod(edge(i*Math.PI/5),edge((i+1)*Math.PI/5),.019,gold)
        }
      }
    } else {
      for(let j=0;j<3;j++)for(let i=0;i<=j;i++)relief(.73+.116*(i-j*.5),-.452+j*.104,.082,.079,0,0xb69acf)
      block(gold,0,-.149,.73,.132,.112,.026)
      for(const s of [-1,1])relief(.73+.075*s,-.096,.099,.042,s*.46,0xe4e88c)
    }
    for(const s of [-1,1])ball(gold,...p(0,-.624,.73+s*.375),.056,.059,.056)
  }
  function court(x,y,z,a,kind) {
    const {p,block}=frame(x,y,z,a)
    const water=kind===1
    const post=(u,v,w,r,h,c)=>cyl(...p(u,v,w),r,h,c)
    block(sand,0,-.124,0,3.87,.34,1.45)
    block(chalk,0,.068,0,3.95,.097,1.49)
    for(const side of [-1,1]) {
      const u=side*1.51
      block(sand,u,.276,0,.68,.325,.71)
      block(chalk,u,.445,0,.74,.094,.78)
      block(blue,u,.29,.36,.29,.186,.019)
      block(gold,u,.29,.378,.107,.107,.018,.785)
      if(kind===0) {
        block(oak,u,1.69,-.073,.166,2.47,.17)
        block(sea,u,.625,-.073,.206,.27,.213)
        for(const h of [.78,2.56])block(gold,u,h,-.073,.194,.062,.197)
        rod(p(u,2.25,-.073),p(u-side*.56,2.86,-.073),.061,oak)
        cluster('pink',...p(u,1.242,.119),1.13,1.92,a,side*.11)
        cluster('grove',...p(u,2.44,-.077),1.06,1.57,a+.33)
      } else {
        obj(urn,water?0x1d7d91:0xbc5b35,...p(u,.487,0),1,1,1)
        post(u,.886,0,.273,.062,chalk)
        for(const s of [-1,1])leaf(0x48834a,...p(u+.171*s,1.31,.016),.094,.304,.102,0,a,-s*.63)
        cluster(water?'lemon':'pink',...p(u,1.34,.04),1.18,.99,a)
      }
    }
    for(let j=-5;j<=5;j++)block(j%2?gold:blue,j*.343,.118,.616,.082,.008,.082,0)
    if(water) {
      post(0,.211,0,.687,.21,blue)
      post(0,.45,0,.293,.31,sand)
      obj(bowl,chalk,...p(0,.461,0),1,1,1)
      post(0,.839,0,.874,.045,sea)
      post(0,.891,0,.752,.041,0x56cbce)
      post(0,1.084,0,.151,.36,blue)
      post(0,1.236,0,.203,.074,gold)
      ball(sea,...p(0,1.396,0),.16,.195,.16)
      for(const side of [-1,1]) {
        const arc=t=>p(side*t*.55,1.441+.69*t-1.21*t*t,0)
        for(let k=0;k<7;k++)rod(arc(k/7),arc((k+1)/7),.019,0x9fe9f4)
        jets?.push({from:p(side*.02,1.44,0),out:[.55*side*Math.cos(a)*2.2,-.55*side*Math.sin(a)*2.2],up:1.55,fall:.5,spread:.16,size:.022})
        ball(0xd8ffff,...p(.55*side,.919,0),.075,.032,.088)
      }
    } else {
      for(const u of [-.83,.83]) {
        block(iron,u,.297,0,.11,.43,.481)
        block(iron,u,.679,-.239,.076,.793,.092)
        block(iron,u,.479,0,.094,.076,.653)
      }
      for(let i=0;i<4;i++)block(i%2?cedar:oak,0,.545,i*.143-.198,2.197,.073,.131)
      for(let i=0;i<3;i++)block(cedar,0,.729+i*.139,-.206,2.197,.114,.059)
    }
    if(kind===0) {
      for(const w of [-.45,.38])block(oak,0,2.83,w,3.92,.145,.13)
      for(const u of [-1.51,1.51])block(oak,u,2.73,-.035,.163,.132,1.28)
      for(let i=-5;i<=5;i++)block(cedar,i*.36,2.969,-.047,.105,.14,1.78)
      for(let i=-3;i<=3;i++) {
        cluster(i%2?'grove':'pink',...p(i*.56,3.097,.05),1.68,1.32,a,.04*i,1.26)
        if(i%2)cluster('pink',...p(i*.57,2.93,.67),1.46,1.03,a,-.12*i)
      }
      for(const u of [-.91,.91]) {
        post(u,2.62,.38,.017,.344,iron)
        ball(lampGlass(0xffdf8a),...p(u,2.366,.38),.112,.16,.112)
        for(const h of [2.21,2.515])post(u,h,.38,.119,.044,gold)
      }
    }
  }
  return {sign,court}
}
