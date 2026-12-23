import * as T from '../../three.module.min.js'
import { blow } from '../wind.js'

// English lavender. A mound of narrow silver leaves carries long bare stems, each
// ending in stacked whorls of buds with a pale tuft of petals at the tip. Every stem
// knows its own foot, so the breeze bends them one by one and never the whole clump.
const {sin, cos, PI, sqrt, hypot} = Math
const golden = 2.39996
const unit = v => { const l = hypot(...v) || 1; return v.map(n => n / l) }
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const linear = hex => new T.Color(hex).toArray()
const violets = [0x4b3aa6, 0x6246bd, 0x7a55cf, 0x8d68dd].map(linear)
const petals = [0xb79bf2, 0xcdb4fa, 0xa27fe8].map(linear)
const calyx = linear(0x57508e), stemGreen = linear(0x7d9a63), stemFoot = linear(0x55713f)
const silver = [0x6f8d63, 0x86a27c, 0x9db694].map(linear), shade = linear(0x33492c)
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t)

// Detail for the three viewing distances: stems, whorls, buds per whorl, leaves.
const levels = [
  {stems: 44, whorls: 9, buds: 5, leaves: 64, bends: 4},
  {stems: 36, whorls: 6, buds: 0, leaves: 30, bends: 2},
  {stems: 17, whorls: 0, buds: 0, leaves: 12, bends: 1},
]
function clump(level) {
  const {stems, whorls, buds, leaves, bends} = levels[level]
  const position = [], normal = [], color = [], root = []
  let foot, phase
  // root: foot of the stem on the plan, its phase, and how far up the stem this is.
  const put = (p, n, c) => {
    position.push(...p); normal.push(...n); color.push(...c)
    root.push(foot[0], foot[2], phase, p[1])
  }
  const tri = (a, b, c, n, ca, cb = ca, cc = ca) => { put(a, n, ca); put(b, n, cb); put(c, n, cc) }
  for (let i = 0; i < stems; i++) {
    const a = i * golden, r = sqrt((i + .5) / stems), out = [cos(a), 0, sin(a)]
    foot = [.17 * r * out[0], 0, .17 * r * out[2]]
    phase = (i * .61803) % 1
    // Outer stems lean further and stand a little lower, which rounds the head.
    const lean = .05 + .40 * r * (.85 + .3 * sin(i * 5.3)), tall = .80 - .20 * r * r + .10 * sin(i * 3.7)
    const at = t => [foot[0] + out[0] * lean * t ** 1.5, tall * t, foot[2] + out[2] * lean * t ** 1.5]
    const top = level === 2 ? .66 : .70, w = level ? .0085 : .0055
    for (let k = 0; k < bends; k++) {
      const p = at(top * k / bends), q = at(top * (k + 1) / bends)
      const c = mix(stemFoot, stemGreen, k / bends), d = mix(stemFoot, stemGreen, (k + 1) / bends)
      for (let s = 0; s < (level ? 1 : 3); s++) {
        const b = a + PI / 2 + s * 2 * PI / 3, e = b + (level ? PI : 2 * PI / 3), n = unit([cos((b + e) / 2), .35, sin((b + e) / 2)])
        const P = [cos(b) * w, 0, sin(b) * w], Q = [cos(e) * w, 0, sin(e) * w], sum = (u, v) => u.map((x, j) => x + v[j])
        tri(sum(p, P), sum(q, P), sum(q, Q), n, c, d, d)
        tri(sum(p, P), sum(q, Q), sum(p, Q), n, c, d, c)
      }
    }
    // The flower head follows the curve of its own stem.
    const base = at(top), tip = at(1), up = unit(tip.map((v, k) => v - base[k])), long = hypot(...tip.map((v, k) => v - base[k]))
    const u = unit(cross(up, [out[2], .2, -out[0]])), v = cross(up, u), tint = violets[i % 4]
    const on = (h, b, rad) => base.map((n, k) => n + up[k] * h * long + (u[k] * cos(b) + v[k] * sin(b)) * rad)
    const face = b => unit(u.map((n, k) => n * cos(b) + v[k] * sin(b) + (k === 1 ? .35 : 0)))
    if (level === 2) {
      for (let s = 0; s < 3; s++) {
        const b = s * 2 * PI / 3 + a, e = b + 2 * PI / 3, n = face((b + e) / 2)
        tri(on(-.05, b, .012), on(.45, b, .034), on(.45, e, .034), n, calyx, tint)
        tri(on(.45, b, .034), on(1.12, 0, 0), on(.45, e, .034), n, tint, petals[i % 3], tint)
      }
    } else for (let k = 0; k < whorls; k++) {
      // One lower whorl hangs apart from the rest, as on the real plant.
      const h = k ? .06 + .84 * k / whorls : -.16, full = k ? .012 + .022 * sin(PI * (.32 + .60 * k / whorls)) : .022, sides = buds || 5
      const c = mix(calyx, tint, k ? .70 : .45), bright = mix(tint, petals[(i + k) % 3], .20 + .40 * k / whorls)
      for (let s = 0; s < sides; s++) {
        const b = s * 2 * PI / sides + k * .55 + i, half = PI / sides
        if (level) {
          const n = face(b)
          tri(on(h, b - half, full * .55), on(h + .11, b, full * 1.2), on(h, b + half, full * .55), n, c, bright, c)
          tri(on(h + .11, b, full * 1.2), on(h + .18, b, full * .3), on(h, b + half, full * .55), n, bright, bright, c)
          continue
        }
        // A plump bud, smooth across its three sides, leaning out from the stem.
        const neck = on(h, b, full * .25), crown = on(h + .135, b, full * 1.12), n = face(b)
        const ring = [0, 1, 2].map(j => {
          const q = j * 2 * PI / 3
          return {p: on(h + .06 - .018 * cos(q), b + half * .78 * sin(q), full * (.80 + .34 * cos(q))), n: face(b + 1.05 * sin(q))}
        })
        for (let j = 0; j < 3; j++) {
          const l = ring[j], m = ring[(j + 1) % 3]
          put(neck, n, c); put(l.p, l.n, tint); put(m.p, m.n, tint)
          put(l.p, l.n, tint); put(crown, n, bright); put(m.p, m.n, tint)
        }
        if ((s * 2 + k + i) % 4) continue
        // An open floret: two small rounded lips, each a folded kite.
        const lip = petals[(s + k) % 3]
        for (const side of [-1, 1]) {
          const mid = on(h + .150, b + side * half * .55, full * 1.42), end = on(h + .185, b + side * half * .50, full * 1.50)
          tri(crown, on(h + .175, b + side * half * .10, full * 1.38), end, n, bright, lip, lip)
          tri(crown, end, mid, n, bright, lip, lip)
        }
      }
    }
    if (level < 2) for (let s = 0; s < 3; s++) {
      const b = s * 2.1 + i
      tri(on(.90, b, .010), on(1.06, b + .5, .011), on(.91, b + 1.4, .010), face(b + .7), tint, petals[(i + s) % 3], tint)
    }
  }
  // Leaves rise from the crown of the plant and fold along the middle.
  for (let i = 0; i < leaves; i++) {
    const a = i * golden + .7, r = sqrt((i + .5) / leaves), out = [cos(a), 0, sin(a)], side = [-out[2], 0, out[0]]
    foot = [.13 * r * out[0], 0, .13 * r * out[2]]
    phase = (i * .7549) % 1
    const reach = .10 + .34 * r, tall = (.44 - .27 * r) * (.85 + .3 * sin(i * 4.1)), w = level === 2 ? .040 : level ? .026 : .017
    const at = (t, s) => foot.map((n, k) => n + out[k] * reach * t ** 1.25 + side[k] * s * w * sin(PI * (.16 + .84 * t)) + (k === 1 ? tall * (1.5 * t - .5 * t * t * (1 + r)) : 0))
    const tone = silver[i % 3], n = unit([out[0] * .7, .9, out[2] * .7]), parts = level ? 1 : 3
    for (let k = 0; k < parts; k++) {
      const t = k / parts, q = (k + 1) / parts, c = mix(shade, tone, t), d = mix(shade, tone, q)
      if (k === parts - 1) tri(at(t, 1), at(1, 0), at(t, -1), n, c, d, c)
      else { tri(at(t, 1), at(q, 1), at(q, -1), n, c, d, d); tri(at(t, 1), at(q, -1), at(t, -1), n, c, d, c) }
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['root', root, 4]])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size))
  return g
}
const shapes = []
export const lavenderShape = level => shapes[level] ??= clump(level)

export function lavenderMaterial(cityLight, twilight) {
  const mat = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide})
  mat.onBeforeCompile = shader => {
    blow(shader)
    shader.vertexShader = `attribute vec4 root;varying vec3 bloomPoint;varying float bloomHeight;
      float own(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 place=instanceMatrix;
      #else
        mat4 place=mat4(1.);
      #endif
      vec2 home=place[3].xz;
      float seed=own(home+root.z*7.), up=root.w;
      // No two plants share a silhouette: each stem has its own height and lean.
      transformed.y*=.84+.30*seed;
      float reach=up*up;
      vec2 feet=(place*vec4(root.x,0.,root.y,1.)).xz;
      float gust=gustAt(feet), rate=1.5+1.9*seed, beat=windClock*rate+root.z*41.+seed*17.;
      // The front bends every stem downwind; each then springs back at its own rate.
      float bow=(.05+.34*gust*gust)*(.62+.6*seed)*reach;
      vec2 swing=vec2(sin(beat),cos(beat*.83+seed*5.))*(.045+.10*gust)*reach;
      // A shiver runs up the flower head behind the gust.
      swing+=.018*gust*vec2(sin(windClock*9.+up*8.+seed*30.),cos(windClock*8.+up*7.+seed*23.))*smoothstep(.45,.9,up);
      vec2 drift=windWay*bow+swing;
      transformed+=windIn(place,vec3(drift.x,-.55*dot(drift,drift)/max(.2,up),drift.y));
      bloomHeight=up;
      bloomPoint=(place*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader = 'varying vec3 bloomPoint;varying float bloomHeight;\n' + shader.fragmentShader
      // Both sides of a thin petal take the light of its outer side.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(.42,1.12,smoothstep(0.,.55,bloomHeight));')
    cityLight?.apply(shader, 'bloomPoint', twilight)
  }
  return mat
}

const edges = [11, 34]
export function lavenderField({scene, plants, cityLight, twilight}) {
  if (!plants.length) return () => {}
  const material = lavenderMaterial(cityLight, twilight), spin = new T.Object3D(), tint = new T.Color()
  const items = plants.map(([x, y, z, size, turn]) => {
    spin.position.set(x, y, z)
    spin.rotation.y = turn
    spin.scale.set(size, size * (.94 + .12 * ((turn * 3.7) % 1)), size)
    spin.updateMatrix()
    return {x, y, z, matrix: spin.matrix.clone(), tone: .90 + .2 * ((turn * 7.1) % 1), level: -1}
  })
  const centre = items.reduce((c, p) => c.add(new T.Vector3(p.x, p.y, p.z)), new T.Vector3()).divideScalar(items.length)
  const sphere = new T.Sphere(centre, 2 + Math.max(...items.map(p => hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z))))
  const meshes = [0, 1, 2].map(level => {
    const mesh = new T.InstancedMesh(lavenderShape(level), material, items.length)
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * items.length), 3)
    mesh.boundingSphere = sphere
    mesh.receiveShadow = true
    mesh.castShadow = level < 2
    mesh.name = 'Lavender ' + level
    scene.add(mesh)
    return mesh
  })
  const last = new T.Vector3(Infinity, 0, 0)
  return function update({position}) {
    if (position.distanceToSquared(last) < .4) return
    last.copy(position)
    let changed = false
    for (const item of items) {
      const d = hypot(item.x - position.x, item.y - position.y, item.z - position.z)
      // A small overlap stops a plant from flickering between two levels.
      const level = edges.filter((edge, k) => d > edge + (item.level > k ? -.7 : .7)).length
      if (level !== item.level) { item.level = level; changed = true }
    }
    if (!changed) return
    for (const mesh of meshes) mesh.count = 0
    for (const {level, matrix, tone} of items) {
      const mesh = meshes[level]
      mesh.setColorAt(mesh.count, tint.setRGB(tone, tone, tone))
      mesh.setMatrixAt(mesh.count++, matrix)
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
  }
}
