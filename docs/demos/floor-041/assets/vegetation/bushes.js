import {BufferGeometry, Float32BufferAttribute, IcosahedronGeometry} from '../../three.module.min.js'

// Low plants for the outer districts. One instance is one clump, so a verge or a
// planter needs no more draw calls than the plain shapes it replaces.
const {sin, cos, PI, sqrt} = Math

// Soft shading comes from the clump as a whole. Each leaf only tilts it a little.
// Leaves are single sheets. workshop.js lights both sides of kind 10 alike.
// sway tells wind.js how the plant gives way.
function finish(position, normal, sway = 1) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
  g.userData.smoothFinish = true
  g.userData.workshop = 10
  g.userData.sway = sway
  return g
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(n => n / l) }

// A round clump that fills the unit sphere, with leaves breaking its outline.
function bush(leaves, turn) {
  const position = [], normal = []
  const core = new IcosahedronGeometry(1, 0).attributes.position
  for (let i = 0; i < core.count; i++) {
    const p = [core.getX(i) * .74, core.getY(i) * .7, core.getZ(i) * .74]
    position.push(...p)
    normal.push(...unit([p[0] * .6, p[1] * .6 - .5, p[2] * .6]))
  }
  for (let i = 0; i < leaves; i++) {
    const y = 1 - 1.55 * (i + .5) / leaves, r = sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + turn
    const out = [r * cos(a), y, r * sin(a)], base = .68 + .1 * sin(i * 5.1 + turn)
    const lift = unit([out[0] + .5 * sin(i * 1.7), out[1] + .55, out[2] + .5 * cos(i * 2.3)])
    const side = unit(cross(lift, unit([sin(i * 3.1), .3, cos(i * 1.9)]))), long = .46 + .13 * sin(i * 4.7), wide = .15 + .035 * cos(i * 2.9)
    const at = (l, w, up) => out.map((n, k) => n * base + lift[k] * long * l + side[k] * wide * w + out[k] * up)
    const [root, left, right, tip] = [at(0, 0, 0), at(.48, 1, .07), at(.48, -1, .07), at(1, 0, -.02)]
    const facing = unit(out.map((n, k) => n + .28 * side[k] * sin(i * 7.3) + (k === 1 ? .7 : 0)))
    for (const p of [root, right, left, left, right, tip]) { position.push(...p); normal.push(...facing) }
  }
  return finish(position, normal)
}
export const bushes = [bush(58, 0), bush(58, 2.1), bush(58, 4.4)]

// A length of vine trained along a wire on z. Lobed leaves hang from the arm
// and overlap like tiles, so the row keeps a flat side and a ragged top.
function vine(leaves, turn) {
  const position = [], normal = []
  const outline = [[0, 0], [.34, -.15], [.64, .12], [.88, .56], [.48, .76], [0, 1.2], [-.48, .76], [-.88, .56], [-.64, .12], [-.34, -.15]]
  for (let i = 0; i < leaves; i++) {
    const t = (i + .5) / leaves, s = i % 2 ? 1 : -1, wave = sin(i * 2.7 + turn), up = ((i * .618 + turn) % 1) * 1.5 - .62
    const root = [s * (.62 - .3 * Math.max(0, up)) * (.75 + .25 * cos(i * 4.3)), up, 2.1 * t - 1.05]
    const out = unit([s, .35 + .8 * Math.max(0, up), .45 * wave]), down = unit([s * .3, -.9 + .9 * Math.max(0, up), .55 * sin(i * 5.9 + turn)])
    const side = unit(cross(down, out)), face = cross(side, down), big = .26 + .06 * cos(i * 3.3)
    const point = ([a, b], fold) => root.map((n, k) => n + big * (side[k] * a + down[k] * b + face[k] * fold))
    const rim = outline.map(p => point(p, -.12 * Math.abs(p[0])))
    const light = unit([out[0], out[1] + .45, out[2]])
    for (let k = 1; k < rim.length - 1; k++) {
      for (const p of [rim[0], rim[k], rim[k + 1]]) { position.push(...p); normal.push(...light) }
    }
    // The shoot that carries the leaf, back to the arm of the vine.
    const heel = [0, -.1, root[2] * .8], thick = [0, .02, .035]
    for (const p of [heel, root, root.map((n, k) => n + thick[k])]) { position.push(...p); normal.push(...light) }
  }
  return finish(position, normal)
}
export const vines = [vine(24, 0), vine(24, 2.3), vine(24, 4.1)]

// Upright blades from one root, one metre tall.
function tuft(blades, spread, wide) {
  const position = [], normal = []
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996, lean = spread * (.35 + .65 * sqrt((i + .5) / blades)), h = .68 + .32 * sin(i * 3.7) ** 2
    const dx = cos(a), dz = sin(a), w = wide * (.8 + .4 * sin(i * 5.3) ** 2)
    const at = (t, s) => [dx * lean * (.22 + t * t) - dz * w * s, h * t * (1 - .12 * t * lean), dz * lean * (.22 + t * t) + dx * w * s]
    const [a0, b0, a1, b1, tip] = [at(0, .8), at(0, -.8), at(.55, 1), at(.55, -1), at(1, 0)]
    for (const p of [a0, b0, a1, a1, b0, b1, a1, b1, tip]) { position.push(...p); normal.push(...unit([dx * .45, .8, dz * .45])) }
  }
  return finish(position, normal, 3)
}
export const reeds = tuft(9, .34, .028)

// Bulrush heads for some of the reeds.
export const rushes = (() => {
  const position = [], normal = []
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + .4, x = .16 * cos(a), z = .16 * sin(a), y = .92 + .16 * sin(i * 2.2)
    for (let k = 0; k < 5; k++) {
      const p = k * 2 * PI / 5, q = (k + 1) * 2 * PI / 5, r = .026
      const [u, v, s, t] = [cos(p), sin(p), cos(q), sin(q)]
      for (const [n, m, h] of [[u, v, -.11], [u, v, .11], [s, t, .11], [u, v, -.11], [s, t, .11], [s, t, -.11]]) {
        position.push(x + r * n, y + h, z + r * m)
        normal.push(n, .1, m)
      }
    }
  }
  return finish(position, normal, 3)
})()
