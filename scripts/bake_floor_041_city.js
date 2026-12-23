// Offline single-bounce diffuse transport. A 1 m voxel grid preserves gaps
// under bridges and arcades. Sample ground-relative probes on a 2 m grid.
export function bakeCity({T, town, scene, daylight, capture, extension}) {
  const width = 480, plane = width ** 2, levels = 88
  const grid = new Uint32Array(plane * levels)
  const index = (x,y,z) => Math.floor(x) + Math.floor(z)*width + Math.floor(y)*plane
  const inside = (x,y,z) => x>=0 && z>=0 && x<width && z<width && y>=0 && y<levels
  const pack = (r,g,b) => 0x1000000 | (Math.round(r*255)<<16) | (Math.round(g*255)<<8) | Math.round(b*255)
  const pixels = extension.texture.image.getContext('2d').getImageData(0,0,1920,1920).data
  const ground = (x,z) => capture.heights[x+481*z]
  for (let z=0;z<width;z++) for (let x=0;x<width;x++) {
    const i = 4*(4*x+2+1920*(4*z+2))
    if (!pixels[i+3]) continue
    const y = Math.max(0,Math.floor(ground(x,z)+2))
    const color = pack(...[0,1,2].map(c=>(pixels[i+c]/255)**2.2))
    for (let j=0;j<=y;j++) grid[index(x,j,z)] = color
  }

  // Use the local axes to reject cells outside rotated buildings.
  const point = new T.Vector3(), inverse = new T.Matrix4()
  const bounds = new T.Box3(), unit = new T.Box3().setFromBufferAttribute(town.cube.attributes.position)
  for (const [matrix, color] of town.batches.get(town.cube)) {
    const {min,max} = bounds.copy(unit).applyMatrix4(matrix)
    if (Math.min(max.x-min.x,max.y-min.y,max.z-min.z)<.22) continue
    inverse.copy(matrix).invert()
    const id = pack(color.r,color.g,color.b)
    for (let z=Math.floor(min.z); z<max.z; z++)
      for (let x=Math.floor(min.x); x<max.x; x++)
        for (let y=Math.floor(min.y); y<max.y; y++) {
          if (!inside(x+240,y+2,z+220)) continue
          point.set(x+.5,y+.5,z+.5).applyMatrix4(inverse)
          if (unit.containsPoint(point)) grid[index(x+240,y+2,z+220)] = id
        }
  }

  // The house kit emits world-space quads with atlas UVs and vertex tint.
  const a=new T.Vector3(), b=a.clone(), c=a.clone(), p=a.clone()
  for (const mesh of scene.children) {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.castShadow || !mesh.material.vertexColors) continue
    const {position,color,uv} = mesh.geometry.attributes
    const ix = mesh.geometry.index
    if (!ix || !color || !uv) continue
    for (let i=0;i<ix.count;i+=3) {
      const j=ix.getX(i)
      a.fromBufferAttribute(position,j)
      b.fromBufferAttribute(position,ix.getX(i+1)).sub(a)
      c.fromBufferAttribute(position,ix.getX(i+2)).sub(a)
      const n = Math.ceil(1.6*Math.max(b.length(),c.length()))
      const id = pack(color.getX(j),color.getY(j),color.getZ(j))
      for (let u=0;u<=n && n>0;u++) for (let v=0;v<=n-u;v++) {
        p.copy(a).addScaledVector(b,u/n).addScaledVector(c,v/n)
        const x=p.x+240, y=p.y+2, z=p.z+220
        if (inside(x,y,z)) grid[index(x,y,z)] = id
      }
    }
  }

  const sun = daylight.offset.clone().normalize()
  const samples = 96
  const rays = Array.from({length:samples},(_,i)=>{
    const y=2*(i+.5)/samples-1, r=Math.sqrt(1-y*y), angle=i*2.39996323
    return [r*Math.cos(angle), y, r*Math.sin(angle)]
  })
  function direct(x,y,z) {
    for (let i=0;i<48;i++) {
      x+=sun.x; y+=sun.y; z+=sun.z
      if (!inside(x,y,z)) break
      if (grid[index(x,y,z)]) return 0
    }
    return daylight.direct/Math.PI
  }
  // RGB atlas tiles: base height and sky visibility, then three irradiance
  // levels. RGB is linear, scaled by two for precision in dim streets.
  const size=240, canvas=document.createElement('canvas')
  canvas.width=canvas.height=2*size
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(480,480)
  const tint=new T.Color(daylight.sun)
  function write(x,z,tile,r,g,b) {
    const offset=4*(x+(tile%2)*size+480*(z+Math.floor(tile/2)*size))
    image.data.set([r*255,g*255,b*255,255],offset)
  }
  for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
    const X=x*2+1, Z=z*2+1, h=ground(X,Z)
    const visibility=[]
    for (const [layer,lift] of [1.25,4.5,10].entries()) {
      const Y=h+2+lift
      let r=0,g=0,b=0,sky=1
      for (const [dx,dy,dz] of rays) {
        let i=X,j=Y,k=Z
        for (let step=0;step<22;step++) {
          const u=i+dx,v=j+dy,w=k+dz
          if (!inside(u,v,w)) break
          const id=grid[index(u,v,w)]
          if (id) {
            // Blend hemispherical visibility with cosine-weighted sky light.
            // Nearby walls close off alleys more than distant silhouettes.
            if (dy>0) sky-=2/rays.length*(.55+.9*dy)/(1+.047*step)
            const cosine=Math.floor(v)!==Math.floor(j) ? -Math.sign(dy)*sun.y :
              Math.floor(u)!==Math.floor(i) ? -Math.sign(dx)*sun.x : -Math.sign(dz)*sun.z
            const sunlight=cosine>0 ? cosine*direct(i,j,k) : 0
            const weight=1/(255*rays.length*(1+step*.055))
            r+=((id>>16)&255)*weight*(.12+tint.r*sunlight)
            g+=((id>>8)&255)*weight*(.14+tint.g*sunlight)
            b+=(id&255)*weight*(.16+tint.b*sunlight)
            break
          }
          i=u;j=v;k=w
        }
      }
      visibility.push(sky)
      write(x,z,layer+1,2*r,2*g,2*b)
    }
    write(x,z,0,(h+4)/72,visibility[0],visibility[2])
  }
  ctx.putImageData(image,0,0)
  return canvas
}
