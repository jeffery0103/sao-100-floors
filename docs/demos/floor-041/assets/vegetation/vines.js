import {vines} from './bushes.js'
import {BufferGeometry,Float32BufferAttribute,IcosahedronGeometry} from '../../three.module.min.js'

// Each cluster is one instance. Share the irregular foliage, alternating
// berries across all rows without instancing every bud.
const sphere = new IcosahedronGeometry(1,0).attributes.position
function clump(draw) {
  const xyz=[], round=[]
  function bud(x,y,z,w,h=w,d=w) {
    for(let j=0;j<sphere.count;j++) {
      xyz.push(x+w*sphere.getX(j),y+h*sphere.getY(j),z+d*sphere.getZ(j))
      round.push(sphere.getX(j),sphere.getY(j),sphere.getZ(j))
    }
  }
  draw(bud)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('normal',new Float32BufferAttribute(round,3))
  g.userData.smoothFinish=true
  return g
}
const {sin,cos,PI}=Math
const grapes=[0,1].map(side=>clump(bud=>{
  for(let row=0;row<4;row++) {
    const n=[5,6,4,1][row], r=[.078,.087,.056,0][row]
    for(let i=0;i<n;i++) {
      if((i+row)%2!==side)continue
      const a=i*2*PI/n+row*.91
      bud(r*cos(a)+.016*row,-row*.092,r*sin(a),.063,.07,.063)
    }
  }
}))
for(const g of grapes) g.userData.workshop=6
export function vineyard({obj,rod,leaf}) {
  function bunch(x,y,z,a) {
    rod([x,y+.15,z],[x,y,z],.012,0x6e782d)
    for(let i=0;i<2;i++)obj(grapes[i],i?0x905797:0x563369,x,y,z,1,1,1,0,a)
    for(const s of [-1,1]) leaf(s>0?0x829934:0x49732e,x+s*.071*cos(a),y+.114,
      z-s*.071*sin(a),.098,.022,.073,0,a,-s*.38)
  }
  function vine(x,y,z,a,k) {
    // Leafy arms trained along the wire, with younger growth above.
    const along=t=>[x+t*sin(a),z+t*cos(a)]
    const [u,v]=along(-.08), [s,t]=along(.1)
    obj(vines[k%3],0x5f8c38,u,y+1,v,.44,.42,.62,0,a)
    obj(vines[(k+1)%3],k%3?0x8fb546:0xa6c64c,s,y+1.24,t,.4,.38,.6,0,a+PI)
    const side=k%2?-1:1
    bunch(x+.32*side*cos(a),y+.927,z-.32*side*sin(a),a)
  }
  return {bunch,vine}
}
