import { BufferGeometry,Float32BufferAttribute } from '../../three.module.min.js'

// A panel spans two rigid ribs. Both edge curves and the hub are fixed.
// The hem follows the canopy instead of floating on a straight rail.
export function awning(radius, rise, fall, start, seed) {
  const xyz=[], uv=[], ix=[], cols=10, rows=7
  function point(u,v,hem) {
    const t=start+Math.PI/6, a=1-u
    const dip=4*u*a, fold=Math.sin(5*Math.PI*u+seed)*dip
    const bulge=.018*fold*v*v+hem*.015*fold
    const r=radius*v+bulge
    const x=r*(a*Math.sin(start)+u*Math.sin(t))
    const z=r*(a*Math.cos(start)+u*Math.cos(t))
    const slack=dip*v*(.053+.012*Math.sin(seed)+.028*v)-.011*fold*v*v
    const y=rise*(.5-v)-slack-hem*(fall+.043*dip+.009*fold)
    xyz.push(x,y,z)
    uv.push(u,1-v*.8-hem*.2)
  }
  for(let j=0;j<=rows+1;j++) for(let i=0;i<=cols;i++){
    const k=xyz.length/3
    point(i/cols,Math.min(1,j/rows),j>rows?1:0)
    if(i && j){
      const p=k-cols-2
      if(j>1) ix.push(p,k-1,p+1)
      ix.push(p+1,k-1,k)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(ix)
  g.computeVertexNormals()
  g.userData.workshop=8
  g.userData.structure='cloth'
  return g
}

// Overlapping terracotta pans. A rolled nose and the underside remain
// visible at street level. Reuse the mesh across the three cafe bays.
export function tiledRoof(){
  const xyz=[],uv=[],ix=[]
  const cols=65,rows=9
  for(let side of [-1,1]) for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
    const phase=i*47+j*31+side, lift=.012*Math.sin(phase)
    const x=(i-32)*.212, z=side*(3.96-j*.44+.019*Math.sin(phase*2))
    const h=.12+.086*j+lift
    const start=xyz.length/3
    for(let t=0;t<3;t++) for(let k=0;k<=6;k++){
      const u=k/6, v=t===2?.51:0
      const bow=.074*Math.sin(u*Math.PI)*(1+.12*Math.cos(phase))
      xyz.push(x+(u-.5)*.219, h+bow+v*.125-(t===0?.047:0)+.01*u*Math.cos(phase),z-side*v)
      uv.push((i+u)/cols,(j+[0,.09,1][t])/rows*.5+(side>0?.5:0))
      if(t && k){
        const b=start+t*7+k
        if(side>0) ix.push(b-8,b-7,b,b-8,b,b-1)
        else ix.push(b-8,b,b-7,b-8,b-1,b)
      }
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(ix)
  g.computeVertexNormals()
  g.userData.structure='roof'
  return g
}
