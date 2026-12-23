import {BufferGeometry, Float32BufferAttribute, IcosahedronGeometry} from '../../three.module.min.js'

// Grazing sheep, split by colour so that a whole flock takes two draw calls.
const ball = new IcosahedronGeometry(1, 1)
function shape(parts) {
  const position = [], normal = [], p = ball.attributes.position
  for (const [x, y, z, w, h, d] of parts) for (let i = 0; i < p.count; i++) {
    const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)], l = Math.hypot(a / w, b / h, c / d)
    position.push(x + a * w, y + b * h, z + c * d)
    normal.push(a / w / l, b / h / l, c / d / l)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
  g.userData.smoothFinish = true
  return g
}
const curls = Array.from({length: 22}, (_, i) => {
  const t = i * 2.39996, v = 1 - 1.75 * (i + .5) / 22, r = Math.sqrt(1 - v * v)
  return [.19 * r * Math.cos(t), .62 + .155 * v, .32 * r * Math.sin(t), .125, .115, .135]
})
const legs = [[-.13, .22], [.13, .22], [-.13, -.24], [.13, -.24]].map(([x, z]) => [x, .2, z, .042, .24, .042])
const head = low => [[0, low, .58 - (.62 - low) * .16, .1, .13, .155], [-.13, low + .06, .5, .07, .03, .035], [.13, low + .06, .5, .07, .03, .035]]
export const fleece = shape([[0, .62, 0, .275, .245, .42], ...curls, [0, .8, .36, .11, .09, .1]])
export const grazing = shape([...legs, ...head(.22), [0, .42, .46, .075, .2, .08]])
export const standing = shape([...legs, ...head(.82), [0, .7, .42, .08, .14, .1]])
