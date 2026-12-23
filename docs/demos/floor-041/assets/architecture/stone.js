import { Shape, ExtrudeGeometry } from '../../three.module.min.js'

const {sin, cos} = Math

export function casting(shape, depth, bevel) {
  const g = new ExtrudeGeometry(shape, {
    depth: depth - 2*bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
  })
  return g.translate(0,0,bevel-depth/2)
}

// Radial joints leave clearance for the bevel at the inside of the arch.
export function archStone(inner,outer,step,depth,bevel,segments,joint = .003) {
  const half = step/2 - (joint ? (bevel+joint)/inner : 0)
  const shape = new Shape()
  for (let i=0; i<=segments; i++) {
    const a = half*(2*i/segments-1), r = outer-bevel
    if (!i) shape.moveTo(r*cos(a),r*sin(a))
    else shape.lineTo(r*cos(a),r*sin(a))
  }
  for (let i=segments; i>=0; i--) {
    const a = half*(2*i/segments-1), r = inner+bevel
    shape.lineTo(r*cos(a),r*sin(a))
  }
  shape.closePath()
  const g=casting(shape,depth,bevel)
  if(joint && outer-inner>.12){
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const wear=Math.min(.016,bevel*.83)
      p.setXYZ(i,x+wear*Math.sin(23*y+11*z),y,z+wear*Math.sin(31*x+16*y))
    }
    g.computeVertexNormals()
    g.userData.structure='arch'
  }
  return g
}
