import { chalk, honey, navy, indigo, cedar, oak, rope, lampGlass } from '../materials/palette.js'
import { streetLamp } from '../street/lamp.js'

export function quayKit({box, cyl, ball, rod, rim, obj, face, rand}) {
  const placeLamp = streetLamp({cyl,obj})
  const {sin, cos, PI:pi} = Math
  const signs = [-1,1], red = 0xdc4931, teal = 0x19838d
  const pick = a => a[Math.floor(rand()*a.length)]
  function plank(x, y, z, w, d, i) {
    let hue = pick([0xfcc596, 0xbf8255, 0xd59a69, 0xfac88b, 0xe3b080, 0xcd966e])
    box(0x835338, x, y - 0.095, z, w, 0.184, d - 0.01)
    const a = rand() > 0.5 ? 1 : -1,
      b = a
    face(
      rand() > 0.5 ? 12 : 13,
      hue,
      [x - (a * w) / 2, y, z + (b * d) / 2],
      [x + (a * w) / 2, y, z + (b * d) / 2],
      [x + (a * w) / 2, y, z - (b * d) / 2],
      [x - (a * w) / 2, y, z - (b * d) / 2],
    )
    for (let s of signs) cyl(x + s * (w / 2 - 0.12), y + 0.003, z, 0.019, 0.009, navy)
  }
  function pile(x, z, lamp = false) {
    const h = lamp ? 3.59 : 0.95 + rand() * 0.23
    cyl(x, -0.91, z, 0.166, 3.89, 0x72462d)
    for (let y of [-0.81, 0.27, 0.9]) cyl(x, y, z, 0.18, 0.091, navy)
    cyl(x, 1.038, z, 0.162, 0.029, cedar)
    for (let j = 0; j < 4; j++) rim(x, 0.59 + j * 0.054, z, 0.183, 0.03, rope, pi / 2)
    if (lamp) placeLamp(x,0,z,true)
  }
  function keg(x, z) {
    const staves = 18
    const R = (t) => 0.322 + 0.089 * sin(t * pi)
    const at = (angle, t, dr = 0) => [x + (R(t) + dr) * sin(angle), 0.053 + t * 1.049, z + (R(t) + dr) * cos(angle)]
    for (let i = 0; i < staves; i++) {
      const a = (2 * pi * i) / staves,
        b = a + (2 * pi) / staves - 0.011
      const hue = pick([0xb77641, 0xca935e, 0x995834, 0xa96838, 0x9c5b30])
      for (let k = 0; k < 6; k++) {
        let t = k / 6
        face(12 + (i % 2), hue, at(a, t), at(b, t), at(b, t + 1 / 6), at(a, t + 1 / 6), [0.68, 0.88, 1, 0.76])
      }
      for (let k of [0.047, 0.261, 0.699, 0.906]) {
        const l = a + (2 * pi) / staves
        face(14, navy, at(a, k, 0.016), at(l, k, 0.016), at(l, k + 0.059, 0.016), at(a, k + 0.059, 0.016))
        if (i % 2 === 0) ball(0xc7965a, ...at(a + 0.14, k + 0.03, 0.016), 0.014, 0.014, 0.014)
      }
    }
    cyl(x, 0.578, z, 0.321, 1.026, oak)
    cyl(x, 1.097, z, 0.309, 0.034, cedar)
    rim(x, 1.117, z, 0.319, 0.022, oak, pi / 2)
    for (let i = 0; i < 4; i++)
      rim(x + 0.028 * sin(i), 1.145 + i * 0.044, z, 0.236 - 0.011 * i, 0.024, rope, pi / 2)
  }
  function lifeRing(x, y, z) {
    // Match the stripes to the torus, so they never project through the life belt.
    const p = (a, b) => [
      x + 0.099 * sin(b),
      y + (0.379 + 0.099 * cos(b)) * cos(a),
      z + (0.379 + 0.099 * cos(b)) * sin(a),
    ]
    const edge = (t) => [x + 0.04 * sin(t * 4), y + 0.504 * cos(t), z + 0.504 * sin(t)]
    for (let i = 0; i < 48; i++) {
      const a = (i * pi) / 24,
        b = ((i + 1) * pi) / 24
      for (let j = 0; j < 10; j++) {
        const c = (j * pi) / 5,
          d = ((j + 1) * pi) / 5
        face(14, (i + 2) % 12 < 4 ? chalk : red, p(a, c), p(b, c), p(b, d), p(a, d))
      }
      rod(edge(a), edge(b), 0.0165, rope)
      if (i % 12 === 0) rod(p(a, 0), edge(a), 0.043, rope)
    }
  }
  function chime(x, y, z, s) {
    cyl(x, y - 0.146 * s, z, 0.009 * s, 0.31 * s, navy)
    cyl(x, y - 0.32 * s, z, 0.057 * s, 0.039 * s, honey)
    ball(lampGlass(0xffde91), x, y - 0.476 * s, z, 0.126 * s, 0.147 * s, 0.126 * s)
    for (let k = 0; k < 6; k++)
      cyl(
        x + 0.119 * s * cos((pi * k) / 3),
        y - 0.48 * s,
        z + 0.119 * s * sin((pi * k) / 3),
        0.008 * s,
        0.23 * s,
        honey,
      )
    rim(x, y - 0.598 * s, z, 0.139 * s, 0.013 * s, teal, pi / 2)
    cyl(x, y - 0.662 * s, z, 0.01 * s, 0.15 * s, rope)
    box(indigo, x, y - 0.9 * s, z + 0.04 * s, 0.155 * s, 0.42 * s, 0.021, 0.19, 0.42, 0)
    for (let i of [-1, 1]) {
      box(honey, x + 0.011 * i * s, y - 0.9 * s, z + 0.057 * s, 0.072 * s, 0.086 * s, 0.012, 0.19, 0.42, 0.77)
      box(chalk, x, y - 1.067 * s, z + 0.09 * s, 0.155 * s, 0.017 * s, 0.016, 0.19, 0.42, 0)
    }
  }
  return {plank, pile, keg, lifeRing, chime}
}
