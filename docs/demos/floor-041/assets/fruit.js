import { finishAs, smoothProfile, sceneProfiles } from './profiles.js'

// Profiles run from blossom end to calyx. Shape the seam, shoulders and
// lobes before caching both the exhibition and the street meshes.
function profile(path, deform, sides=20) {
  const mesh=smoothProfile(path,sides)
  if(deform) for(const g of [mesh,sceneProfiles.get(mesh)]) {
    const p=g.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const [r,h]=deform(Math.atan2(x,z),y)
      p.setXYZ(i,x*r,h,z*r)
    }
    g.computeVertexNormals()
  }
  return finishAs(mesh,6)
}
const {sin,cos,PI}=Math
export const lemonShape=profile([[0,-1.22],[.16,-1.17],[.24,-1.05],[.55,-.9],[.82,-.62],
  [.98,-.29],[1,.11],[.92,.49],[.68,.83],[.32,1.03],[.19,1.14],[0,1.16]],null,12)
const orange=profile([[0,-.93],[.18,-.97],[.56,-.82],[.84,-.55],[.99,-.19],[1,.12],
  [.9,.49],[.66,.77],[.35,.94],[.11,.95],[0,.91]])
const green=profile([[0,-.77],[.34,-.94],[.6,-.85],[.86,-.52],[1,.04],[.98,.46],
  [.82,.79],[.57,.92],[.33,.88],[.13,.68],[0,.65]],(a,y)=>[1+.023*cos(a*5),y])
const mandarin=profile([[0,-.57],[.25,-.7],[.65,-.62],[.91,-.39],[1,0],[.93,.4],
  [.74,.6],[.44,.67],[.17,.61],[0,.58]],(a,y)=>[1+.026*cos(a*10),y])
const red=profile([[0,-.86],[.28,-.98],[.56,-.82],[.72,-.51],[.95,-.04],[1,.4],
  [.91,.73],[.68,.98],[.41,.95],[.16,.73],[0,.68]],(a,y)=>[1+.044*sin(a*5),y])
const peach=profile([[0,-1.03],[.22,-.91],[.58,-.78],[.89,-.45],[1,.01],[.97,.48],
  [.8,.77],[.54,.92],[.29,.86],[0,.6]],(a,y)=>{
    const seam=Math.exp(-13*(1-cos(a)))
    return [1-.137*seam,y-.11*seam*Math.max(0,y)]
  },32)
const pear=profile([[0,-1.05],[.36,-1.12],[.72,-.99],[.95,-.67],[1,-.28],[.91,.12],
  [.65,.48],[.46,.91],[.39,1.18],[.21,1.33],[0,1.29]])
const strawberry=profile([[0,-1.29],[.19,-1.22],[.44,-.94],[.71,-.51],[.94,-.04],
  [1,.33],[.92,.63],[.73,.84],[.44,.93],[.2,.89],[0,.82]])
export const fruits = [
  ['檸檬',lemonShape,0xffcb17,.098,1.22,1.16],['甜橙',orange,0xff8514,.115,.97,.92],
  ['青蘋果',green,0x99c22f,.111,.94,.69],['蜜柑',mandarin,0xff9f09,.108,.7,.62],
  ['紅蘋果',red,0xd12a27,.109,.98,.7],['水蜜桃',peach,0xff9866,.114,1.03,.7],
  ['西洋梨',pear,0x9bb437,.093,1.12,1.3],['草莓',strawberry,0xe52337,.088,1.29,.87],
]

export function fruitKit({obj,ball,leaf,rod}) {
  // Anchor the base to a shelf or icing. All three axes use the same unit.
  return function fruit(id,x,base,z,angle=0,unit=fruits[id][3]) {
    const [,shape,color,,bottom,top]=fruits[id]
    const y=base+bottom*unit, h=y+unit*top
    obj(shape,color,x,y,z,unit,unit,unit,0,angle)
    if(id===7) {
      for(let i=0;i<7;i++) {
        const a=angle+i*2*PI/7
        leaf(i%2?0x457a2a:0x699c32,x+.38*unit*sin(a),h+.082*unit,z+.38*unit*cos(a),
          .225*unit,.069*unit,.49*unit,.14,a)
      }
      // Follow each shoulder ring with staggered rows of achenes.
      for(const [v,r,n] of [[-.89,.465,5],[-.46,.73,8],[.02,.944,10],[.46,.956,11],[.74,.799,8]]) {
        for(let i=0;i<n;i++) {
          const a=angle+i*2*PI/n+v*.63
          ball(0xffd78d,x+r*unit*sin(a),y+v*unit,z+r*unit*cos(a),
            .045*unit,.082*unit,.043*unit,v<0?.43:-.35,a)
        }
      }
    } else if (id===1 || id===3) {
      for(let i=0;i<5;i++){
        const a=angle+i*1.257
        leaf(0x657e28,x+.11*unit*sin(a),h+.024*unit,z+.11*unit*cos(a),
          .075*unit,.045*unit,.14*unit,0,a)
      }
    } else {
      const stem=id===6?.4:id===0?.15:.48
      rod([x,h-.04*unit,z],[x+.1*unit,h+stem*unit,z],.052*unit,0x68422b)
      leaf(0x528333,x+.32*unit*cos(angle),h+stem*unit,z-.32*unit*sin(angle),
        .49*unit,.054*unit,.205*unit,0,angle,.43)
    }
  }
}
