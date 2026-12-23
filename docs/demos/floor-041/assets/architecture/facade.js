import * as T from '../../three.module.min.js'

// Painted quads for walls, roofs and windows, merged into one mesh per block.
export function facadeKit({ scene, paint, box, obj }) {
  const { sin, cos } = Math
  let pos = [],
    uv = [],
    rgb = [],
    ix = []
  // Street blocks share a quad index pattern. Store vertex attributes once
  // per block and leave movable decorations and instanced trim to the kit.
  let restored, recording, blockIndex, quads=0, pending=[]
  function facades(saved,capture) {
    restored = saved?.blocks
    recording = capture ? (capture.blocks = []) : null
    blockIndex = 0
  }
  function face(id, tint, a, b, c, d, shade = [1, 1, 1, 1]) {
    quads++
    if (restored) return
    const k = pos.length / 3,
      col = new T.Color(tint),
      x = id % 4,
      y = Math.floor(id / 4)
    let i = 0
    for (let p of [a, b, c, d]) {
      pos.push(...p)
      uv.push((x + (i === 1 || i === 2 ? 0.993 : 0.007)) / 4, 1 - (y + (i < 2 ? 0.993 : 0.007)) / 4)
      let l = shade[i++]
      rgb.push(col.r * l, col.g * l, col.b * l)
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  function flush() {
    if (!restored && !ix.length) return
    const g = new T.BufferGeometry()
    if (restored) {
      const vertices = restored[blockIndex++]
      const count = vertices.length/11
      let offset = 0
      for (const [name,width] of [['position',3],['color',3],['uv',2],['normal',3]]) {
        g.setAttribute(name,new T.BufferAttribute(vertices.subarray(offset,offset+width*count),width))
        offset += width*count
      }
      for (let k=0;k<count;k+=4) ix.push(k,k+1,k+2,k,k+2,k+3)
      g.setIndex(ix)
    } else {
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(ix)
      g.computeVertexNormals()
      if (recording) recording.push(g.attributes)
    }
    if(pending.length) obj.detail.facades(g,pending)
    pending=[]
    quads=0
    g.userData.structure='wall'
    g.computeBoundingSphere()
    const group = new T.Mesh(g, paint)
    group.receiveShadow = group.castShadow = true
    scene.add(group)
    pos = []
    rgb = []
    uv = []
    ix = []
  }
  // The facade's positive local Z always points outside.
  function frame(x, y, z, a = 0) {
    const C = cos(a),
      S = sin(a)
    const p = (u, v, w = 0) => [x + C * u + S * w, y + v, z - S * u + C * w]
    const block = (c, u, v, w, b, h, d, roll = 0) => box(c, ...p(u, v, w), b, h, d, 0, a, roll)
    const panel = (id, c, u, v, w, b, h, s) =>
      restored ? quads++ : face(id, c, p(u - b / 2, v, w), p(u + b / 2, v, w), p(u + b / 2, v + h, w), p(u - b / 2, v + h, w), s)
    return { p, block, panel }
  }
  // Mark which quads of the block belong to a house, so its distant level can drop them.
  const houses = {
    open(house) {
      house.start=quads
      pending.push(house)
    },
    close(house) { house.end=quads },
  }
  return { face, flush, frame, facades, houses }
}
