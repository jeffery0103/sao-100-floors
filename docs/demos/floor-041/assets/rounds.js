import { SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry } from '../three.module.min.js'

// Subdivide a primitive by its world radius, so that the facets stay a similar
// size on a lamp finial, a column and an observatory dome.
const bands = [.1, .6, 2.5]
const cuts = {
  SphereGeometry: [[20,12],[48,32],[80,48]].map(([w,h]) => new SphereGeometry(1,w,h)),
  CylinderGeometry: [32,64,96].map(n => new CylinderGeometry(1,1,1,n)),
  ConeGeometry: [32,64,96].map(n => new ConeGeometry(1,1,n)),
}
const rings = new Map()

// Only the shared unit primitives are swapped. Bespoke profiles pass through.
export function rounder(primitives) {
  const shared = new Set(primitives)
  return (g,scale) => {
    if (g.type==='TorusGeometry') {
      const {radius,tube,tubularSegments,arc} = g.parameters
      if (tubularSegments>=48) return g
      const large = radius*scale>=.6, key = [radius,tube,arc,large].join('/')
      if (!rings.has(key)) rings.set(key,new TorusGeometry(radius,tube,large ? 12 : 8,large ? 80 : 40,arc))
      return rings.get(key)
    }
    const band = bands.findLastIndex(r => scale>=r)
    return shared.has(g) && band>=0 ? cuts[g.type][band] : g
  }
}
