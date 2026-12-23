import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from '../three.module.min.js'

// The gallery inspects one object at a time. The coast batches many copies
// and uses a second profile with fewer subdivisions at the same dimensions.
export const sceneProfiles = new WeakMap()
export function turned(points, sides, sceneSides = Math.ceil(sides*.625)) {
  const path = points.map(([r,y]) => new Vector2(r,y))
  const g = new LatheGeometry(path,sides)
  sceneProfiles.set(g,new LatheGeometry(path,sceneSides))
  return g
}

// Food, glaze and glass do not take the architectural wood/plaster atlas.
export function finishAs(g,kind) {
  g.userData.workshop=kind
  const scene=sceneProfiles.get(g)
  if(scene) scene.userData.workshop=kind
  return g
}

export function smoothProfile(...args) {
  const g = turned(...args)
  g.userData.smoothFinish = sceneProfiles.get(g).userData.smoothFinish = true
  return g
}

// Reuse three cuts across the town. A wide flat face carries the grain, with
// an uneven bevel and one short worn section on the exposed upper edge.
function cut(index,compact) {
  const position = [], uv = []
  const nick = [.19, .72, .39][index]
  const stations = compact ? [0,.009,.991,1] : [0,.009,nick-.043,nick,nick+.026,.991,1]
  const rings = stations.map((u,i) => {
    const end = i === 0 || i === stations.length-1
    const y = end ? .414 : .5, z = end ? .435 : .5
    const wear = u === nick ? .18 : 0
    const lift = .027*Math.sin(u*Math.PI)*Math.cos(index*3)
    const b = .068 + .027*Math.sin(i*3.7+index)
    return [[-y,-z+.09],[-y+b,-z],[y-b,-z],[y,-z+.1],
      [y,z-.12-wear],[y-b-wear,z],[-y+b,z],[-y,z-.1]]
      .map(([v,w]) => [u-.5,v+lift,w])
  })
  function vertex(p,axis) {
    position.push(...p)
    uv.push(p[axis===0 ? 2 : 0]+.5, p[axis===1 ? 2 : 1]+.5)
  }
  for (let i=1; i<rings.length; i++) {
    const a = rings[i-1], b = rings[i]
    for (let j=0; j<8; j++) {
      const k = (j+1)%8
      for (const p of [a[j],a[k],b[k],a[j],b[k],b[j]]) vertex(p,j===3 || j===7 ? 1 : 2)
    }
  }
  for (const ring of [rings[0].slice().reverse(),rings.at(-1)]) {
    for (let j=1; j<7; j++) for (const p of [ring[0],ring[j],ring[j+1]]) vertex(p,0)
  }
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(position,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}
export const boards = [0,1,2].map(i => {
  const g = cut(i,false)
  sceneProfiles.set(g,cut(i,true))
  return g
})
