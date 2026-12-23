import {workshop} from './assets/materials/workshop.js'
import { lampGlass, isLamp } from './assets/materials/palette.js'
import { valleyRail } from './valley-rail.js'
import { marketX } from './plaza.js'
// Metal sections and masonry are baked by span, leaving only the tram in motion.
export function harbourLine({ T, scene, cyl, ball, rod, cluster, twilight, noiseField, exhibit, form, cityLight }) {
  const { sin, cos, PI: pi } = Math,
    V = T.Vector3
  const blue = 0x243949,
    steel = 0x395363,
    edge = 0x668080,
    brass = 0xd5a45a,
    oxide = 0x408188,
    shadow = 0x132b3b
  let seed = 53871
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const choose = (arr) => arr[Math.floor(arr.length * random())]
  const metal = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 28,
    specular: 0x423b32,
    side: T.DoubleSide,
  })
  metal.onBeforeCompile = (sh) => {
    workshop(sh,'craft=position;',`
      float grain=sampleCraft((craft.zy+craft.x*vec2(.57,.86))*1.5,vColor.r>vColor.b*1.5?1.:0.);
      diffuseColor.rgb*=1.+strength*.54*grain*(1.-lampLit);
      bump=grain*.0009;
    `,true)
    sh.uniforms.patinaMap = { value: noiseField }
    sh.uniforms.evening = twilight
    sh.vertexShader =
      'attribute float lit;varying float lampLit;varying vec3 metalPoint,metalSite;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n metalPoint=position;lampLit=lit;metalSite=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader =
      'varying float lampLit;varying vec3 metalPoint,metalSite;uniform sampler2D patinaMap;uniform float evening;\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
 vec2 uvM=metalPoint.zy+vec2(.32,.73)*metalPoint.x;
 vec3 wear=texture2D(patinaMap,uvM*.14).rgb-.5;
 float salt=texture2D(patinaMap,uvM*vec2(.47,.069)).g;
 diffuseColor.rgb*=clamp(1.+.81*wear.g+.49*wear.r,.62,1.33);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.21,.092),smoothstep(.55,.83,salt+wear.r*.5)*.19);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
 if(lampLit>.5)
 outgoingLight+=vec3(1.,.57,.18)*(.48+1.58*evening);
 #include <opaque_fragment>`,
        )
    // Stations, tracks and trams take the same street light as the houses.
    cityLight?.apply(sh, 'metalSite', twilight, true)
  }
  let positions = [],
    colors = [],
    lit = [],
    indices = []
  const rgb = new T.Color()
  function vertex(v, tint, f) {
    positions.push(v.x, v.y, v.z)
    rgb.set(tint)
    colors.push(rgb.r * f, rgb.g * f, rgb.b * f)
    lit.push(isLamp(tint) ? 1 : 0)
  }
  function panel(a, b, c, d, tint, shade = 1) {
    const n = positions.length / 3
    vertex(a, tint, shade)
    vertex(b, tint, shade)
    vertex(c, tint, shade)
    vertex(d, tint, shade)
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  function bake(parent = scene) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('lit', new T.Float32BufferAttribute(lit, 1))
    geometry.setIndex(indices)
    geometry.userData.structure='rail'
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, metal)
    mesh.receiveShadow = true
    parent.add(mesh)
    positions = []
    colors = []
    lit = []
    indices = []
    return mesh
  }
  // Sweep a rectangular section along curves in a vertical plane. The side wall
  // carries its own colour gradient so the lattice reads even against the sky.
  function strip(path, width, depth, tint, segments) {
    let prev
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        center = path(t)
      const tangent = path(Math.min(1, t + 0.001))
        .sub(path(Math.max(0, t - 0.001)))
        .normalize()
      const out = new V(1, 0, 0),
        up = tangent.clone().cross(out)
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) =>
        center
          .clone()
          .addScaledVector(out, (u * depth) / 2)
          .addScaledVector(up, (v * width) / 2),
      )
      if (prev)
        for (let j = 0; j < 4; j++)
          panel(prev[j], prev[(j + 1) % 4], corners[(j + 1) % 4], corners[j], tint, [0.64, 0.84, 1.06, 0.97][j])
      prev = corners
    }
  }
  function disc(x, y, z, r, w, c, n = 12) {
    strip((t) => new V(x, y + r * sin(t * 2 * pi), z + r * cos(t * 2 * pi)), w, w * 1.3, c, n)
  }
  function block(x, y, z, w, h, d, c) {
    const pt = (a, b, k) => new V(x + (a * w) / 2, y + (b * h) / 2, z + (k * d) / 2)
    for (let s of [-1, 1]) {
      panel(pt(s, -1, -1), pt(s, -1, 1), pt(s, 1, 1), pt(s, 1, -1), c)
      panel(pt(-1, s, -1), pt(1, s, -1), pt(1, s, 1), pt(-1, s, 1), c, s > 0 ? 1 : 0.72)
      panel(pt(-1, -1, s), pt(1, -1, s), pt(1, 1, s), pt(-1, 1, s), c, 0.91)
    }
  }
  if (exhibit && exhibit !== 'tram')
    return valleyRail({T,scene,panel,bake,exhibit,form})
  // A ventilated clerestory, timber framing, recessed end doors, couplers
  // and individual sash lights follow each carriage as a single rigid mesh.
  const tram = new T.Group()
  scene.add(tram)
  for (let k = -1; k <= 1; k++) {
    const z = exhibit ? 3.98 * k : 0
    block(0, 0.45, z, 1.57, 0.34, 3.81, shadow)
    block(0, 1.46, z, 1.91, 1.81, 3.74, 0xa63823)
    block(0, 1.82, z, 1.958, 1.14, 3.78, lampGlass(0xffde9f))
    block(0, 2.424, z, 2.11, 0.082, 3.91, brass)
    block(0, 2.521, z, 2.19, 0.137, 3.95, blue)
    block(0, 2.653, z, 1.63, 0.147, 3.68, oxide)
    block(0, 2.757, z, 1.17, 0.11, 3.09, shadow)
    block(0, 2.863, z, 1.26, 0.103, 3.19, steel)
    for (let s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        const u = z + 0.719 * j,
          door = j === -2
        if (door) {
          block(s * 0.968, 1.42, u, 0.054, 1.93, 0.685, 0x77371e)
          block(s * 1.007, 0.934, u, 0.064, 0.65, 0.49, 0xc45123)
          block(s * 1.075, 0.407, u, 0.275, 0.084, 0.713, brass)
        }
        block(s * 0.991, 1.83, u, 0.054, 0.936, 0.604, 0x322d2c)
        block(s * 1.013, 1.79, u, 0.044, 0.731, 0.531, 0x18354a)
        block(s * 1.028, 2.03, u, 0.023, 0.149, 0.519, 0x366476)
        block(s * 1.032, 1.927, u, 0.031, 0.042, 0.575, brass)
        block(s * 1.031, 2.21, u, 0.037, 0.096, 0.521, lampGlass(0xffd685))
        block(s * 1.019, 1.345, u, 0.057, 0.066, 0.628, 0x844827)
        if (!door) {
          block(s * 0.97, 0.945, u, 0.045, 0.406, 0.603, 0x6b251e)
          block(s * 0.995, 0.95, u, 0.036, 0.344, 0.528, 0xc04725)
          if (j === 0) {
            disc(s * 1.036, 0.95, u, 0.138, 0.029, 0xfad092, 12)
            block(s * 1.045, 0.95, u, 0.042, 0.106, 0.11, brass)
          }
        }
      }
      for (const h of [0.626, 0.724, 1.204, 2.37]) block(s * 0.996, h, z, 0.051, 0.054, 3.801, brass)
      for (let j = -6; j <= 6; j++) block(0.602 * s, 2.766, z + 0.226 * j, 0.035, 0.081, 0.069, brass)
      for (let end of [-1, 1]) {
        const tip = z + end * 1.91
        block(0.61 * s, 1.814, tip, 0.51, 0.91, 0.064, blue)
        block(0.61 * s, 1.994, tip + end * 0.043, 0.499, 0.048, 0.042, brass)
        block(0.621 * s, 0.926, tip, 0.41, 0.337, 0.062, 0x77281b)
        block(0.621 * s, 0.973, tip + 0.034 * end, 0.194, 0.194, 0.051, lampGlass(0xffe290))
        block(0.927 * s, 1.484, tip, 0.047, 1.823, 0.071, brass)
        disc(0.814 * s, 0.402, z + end * 1.24, 0.191, 0.131, shadow)
        disc(0.893 * s, 0.402, z + end * 1.24, 0.102, 0.052, edge)
        block(0.838 * s, 0.536, z + end * 1.24, 0.19, 0.124, 0.609, steel)
      }
    }
    for (let end of [-1, 1]) {
      const tip = z + end * 1.91
      block(0, 1.471, tip, 0.621, 1.902, 0.081, 0x793b1f)
      block(0, 1.781, tip + end * 0.041, 0.514, 0.842, 0.053, shadow)
      block(0, 1.006, tip + end * 0.049, 0.479, 0.46, 0.061, 0xba562b)
      block(0, 2.33, tip + end * 0.052, 0.73, 0.213, 0.048, blue)
      block(0, 2.337, tip + end * 0.083, 0.39, 0.081, 0.031, lampGlass(0xffd685))
      block(0, 0.566, tip, 1.93, 0.152, 0.092, steel)
      block(0, 0.41, tip, 0.263, 0.21, 0.202, blue)
    }
    bake(tram)
  }
  if (exhibit === 'tram') return
  const animateLine = valleyRail({ T, scene, panel, bake, cars: tram.children })
  // Flat-cut quay stones have irregular joints, salt-darkened footings and deep
  // recesses just beneath the coping. Keep the gap at the landing and causeway.
  for (let j = 0; j < 4; j++) {
    const y = 0.072 - j * 0.318
    for (let x = -39.87; x < 39.98; ) {
      const length = Math.min(40 - x, 0.51 + random() * 0.63)
      const mid = x + 0.5 * length
      if (!(Math.abs(mid) < 2.13 || (mid > 27.46 && mid < 36))) {
        const tint = choose([0xe9cba0, 0xf2d6aa, 0xe6c19c, 0xcfaf94, 0xf6e4c7, 0xdcb791])
        const c = new T.Color(tint).multiplyScalar([1, 0.87, 0.72, 0.47][j])
        block(mid, y - 0.142, 10.02, length - 0.013, 0.301, 0.103 + random() * 0.076, c)
      }
      x += length
    }
  }
  bake()
  // Woven canvas cut to shape around each market bay. Every stripe continues
  // over the curved hem. Separate face colours give the folds a soft shadow.
  for (let stall = 0; stall < 4; stall++) {
    const cloth = [0xd99a47, 0xb86340, 0x3a817b, 0xce8a43][stall]
    const dip = 0.117 + random() * 0.074
    const shape = (u, v) => {
      const x = marketX(9) + 4 * stall + 0.4 * u
      const fold = 0.021 * cos(pi * u * 2) + 0.006 * cos(pi * u * 4) + 0.008 * sin(11 * u)
      const sag = dip * sin((pi * u) / 10)
      return new V(x, 3.54 - 0.774 * v - 0.164 * sin(v * pi) - sag * v + fold * (0.4 + 0.6 * v), 1.445 + 1.84 * v)
    }
    const hem = (u, h) => {
      const p = shape(u, 1)
      p.y -= h * (0.175 + 0.116 * Math.sqrt(Math.max(0, 1 - (2 * (u - Math.floor(u)) - 1) ** 2)))
      p.z += h * (0.061 + 0.023 * sin(u * 2 * pi))
      return p
    }
    for (let j = 0; j < 10; j++) {
      const dye = j % 2 ? 0xfff4d8 : cloth
      for (let k = 0; k < 8; k++) {
        const u = j + k / 8,
          w = u + 0.125
        for (let l = 0; l < 6; l++) {
          const v = l / 6,
            d = (l + 1) / 6
          panel(shape(u, v), shape(w, v), shape(w, d), shape(u, d), dye, 0.97 + 0.036 * sin(k))
        }
        panel(hem(u, 0), hem(w, 0), hem(w, 0.86), hem(u, 0.86), dye)
        panel(hem(u, 0.86), hem(w, 0.86), hem(w, 0.94), hem(u, 0.94), j % 2 ? cloth : 0xffebbf)
        panel(hem(u, 0.94), hem(w, 0.94), hem(w, 1), hem(u, 1), dye)
      }
    }
    for (let k of [0, 10])
      panel(shape(k, 0), shape(k, 1), hem(k, 0.86), new V(marketX(9) + stall * 4 + 0.4 * k, 3.31, 1.445), cloth)
    const x = marketX(11) + stall * 4
    // Hanging sets of produce with different silhouettes between the stalls.
    for (let col of [-1, 1]) {
      const u = x + 1.38 * col
      rod([u, 3.12, 2.31], [u, 2.11, 2.31], 0.009, 0xb69a6a)
      const basket = col === 1 || stall === 2
      if (basket) {
        for (let j = 0; j < 3; j++) {
          const a = (j * pi * 2) / 3
          rod([u, 2.66, 2.31], [u + 0.253 * cos(a), 2.1, 2.31 + 0.253 * sin(a)], 0.009, 0xb68953)
        }
        for (let k = 0; k < 6; k++)
          cyl(u, 1.97 + 0.029 * k, 2.31, 0.17 + 0.018 * k, 0.029, k % 2 ? 0x86542b : 0xbe8547)
        for (let k = 0; k < 3; k++)
          cluster(
            stall === 2 ? 'pink' : 'lemon',
            u + 0.19 * sin(k * 2.1),
            2.1 + random() * 0.16,
            2.31 + 0.21 * cos(k * 2.1),
            0.77,
            0.68,
            k * 1.22,
            0.37 * k,
          )
      } else {
        for (let k = 0; k < 13; k++) {
          const a = k * 2.39,
            r = 0.12 - 0.006 * k
          ball(
            stall === 1 ? 0xbb3821 : stall === 0 ? 0xf6ae19 : 0xc27938,
            u + r * cos(a),
            2.62 - 0.042 * k,
            2.31 + r * sin(a),
            0.061,
            0.086,
            0.064,
            0.18 * sin(a),
            0,
            0.28 * cos(a),
          )
        }
      }
    }
  }
  const clothMesh = bake()
  clothMesh.castShadow = true
  // Gilded fretwork and small rain gutters on the barrel vault.
  for (let k = 0; k < 8; k++) {
    const x = marketX(10) + k * 2
    for (const side of [-1, 1]) {
      const z = -3 + side * 4.51
      block(x, 3.62, z, 2.03, 0.095, 0.19, brass)
      block(x, 3.53, z, 2.05, 0.11, 0.19, blue)
      for (let j = 0; j < 9; j++) {
        const h = 3.72 + 0.57 * Math.sqrt(1 - ((j - 4) / 4) ** 2)
        block(x + (j - 4) * 0.212, (h + 3.54) / 2, z, 0.024, h - 3.54, 0.04, steel)
      }
    }
    for (let k = 0; k < 2; k++) {
      const arc = (t, u) => new V(x + u, 3.54 + 4.56 * sin(t), -3 + 4.56 * cos(t))
      for (let j = 0; j < 9; j++) {
        const a = (j * pi) / 9,
          b = ((j + 1) * pi) / 9
        const u = (k ? 1 : -1) * 0.965
        rod(arc(a, u).toArray(), arc((a + b) * 0.5, 0).toArray(), 0.019, edge)
        rod(arc((a + b) * 0.5, 0).toArray(), arc(b, -u).toArray(), 0.019, edge)
      }
    }
  }
  bake()

  // A glazed lemon planter leans out over the first moorings. The curved
  // leaf blades and their crimped midribs are modelled for views below the crown.
  const anchors = []
  const planter = (x, z, scale, dir, withBells = false) => {
    const P = (a, b, c) => new V(x + a * dir * scale, b * scale, z + c * scale)
    const line = (a, b, w, c) => rod(a.toArray(), b.toArray(), w * scale, c)
    const sections = [
      [0, 0.27],
      [0.085, 0.315],
      [0.15, 0.29],
      [0.39, 0.426],
      [0.7, 0.471],
      [0.82, 0.392],
      [0.877, 0.359],
      [0.9, 0.404],
      [0.96, 0.404],
    ]
    for (let j = 1; j < sections.length; j++) {
      const at = (a, k) => P(sections[k][1] * cos(a), sections[k][0], sections[k][1] * sin(a))
      for (let k = 0; k < 48; k++) {
        const a = (k * pi) / 24,
          b = a + pi / 24
        panel(at(a, j - 1), at(b, j - 1), at(b, j), at(a, j), [1, 5, 7].includes(j) ? 0x24589a : 0xf4dec0)
        if (j === 4) {
          const spot = (a, y) => P((0.43 + 0.045 * y) * cos(a), 0.39 + 0.31 * y, (0.43 + 0.045 * y) * sin(a))
          const h = 0.5 + 0.21 * sin(a * 6),
            v = 0.5 + 0.21 * sin(b * 6)
          panel(spot(a, h - 0.15), spot(b, v - 0.15), spot(b, v + 0.17), spot(a, h + 0.17), 0x215493)
        }
      }
    }
    cyl(x, 0.94 * scale, z, 0.365 * scale, 0.038 * scale, 0x5c3b2a)
    const base = P(0.065, 1.96, 0.06),
      fork = P(0.04, 2.65, 0.16)
    line(P(0, 0.8, 0), base, 0.091, 0x6e4731)
    line(base, fork, 0.071, 0x785539)
    function spray(root, direction, n) {
      const a = direction
      for (let k = 0; k < n; k++) {
        const angle = a + 2.399 * k,
          length = scale * (0.114 + random() * 0.167)
        const d = new V(cos(angle), -0.64 + random() * 1.51, sin(angle)).normalize().multiplyScalar(length)
        const across = new V(sin(angle), random() - 0.5, -cos(angle))
          .normalize()
          .multiplyScalar(length * (0.16 + 0.09 * random()))
        const start = root.clone().addScaledVector(d, 0.03),
          tip = root.clone().addScaledVector(d, 1.19)
        const soften = (side, t) =>
          start
            .clone()
            .addScaledVector(d, t)
            .addScaledVector(across, side)
            .add(new V(0, length * (0.12 - 0.108 * t * t), 0))
        const c = choose([0x295820, 0x577a27, 0x68922b, 0x356b33, 0x437b25, 0x8da431])
        for (const s of [-1, 1]) {
          const A = soften(s * 0.64, 0.29),
            B = soften(s, 0.61),
            C = soften(s * 0.5, 0.92)
          const center = soften(0, 0.56)
          center.y += length * 0.091
          panel(start, A, B, center, c, s > 0 ? 0.68 : 1.12)
          panel(center, B, C, tip, c, s > 0 ? 0.89 : 1.31)
        }
      }
    }
    for (let k = 0; k < 9; k++) {
      const a = k * 2.39,
        rad = 0.64 + random() * 0.61
      const baseY = 3.32 + 0.61 * random()
      const elbow = P(0.52 + 0.72 * rad * cos(a), baseY, 0.24 + 0.57 * rad * sin(a))
      const end = P(0.84 + 1.14 * rad * cos(a), baseY + 0.34 + 0.46 * random(), 0.51 + 0.84 * rad * sin(a))
      line(k % 2 ? fork : base, elbow, 0.031, 0x69442c)
      line(elbow, end, 0.024, 0x765633)
      if (withBells && (k === 3 || k === 8)) anchors.push(elbow.clone().lerp(end, 0.84))
      for (let j = 0; j < 8; j++) {
        const stop = elbow.clone().lerp(end, j / 8)
        const tip = stop
          .clone()
          .add(new V(0.33 * scale * sin(j * 2.4), scale * (random() * 0.41 - 0.14), scale * 0.35 * cos(j * 2.4)))
        line(stop, tip, 0.009, 0x70522e)
        spray(tip, a + j, 9)
        if (random() < 0.31) {
          const lemon = tip.clone().add(new V(0.023, -0.169 * scale, 0.038))
          line(tip, lemon, 0.0056, 0x5c672d)
          ball(
            choose([0xf6b209, 0xfac322, 0xffb812, 0xeabd17]),
            ...lemon.toArray(),
            0.08 * scale,
            0.114 * scale,
            0.079 * scale,
            0.15,
            a,
            0.23,
          )
          ball(0xd2930d, lemon.x + 0.012, lemon.y - 0.107 * scale, lemon.z, 0.015, 0.019, 0.014)
        }
      }
    }
    for (let i = 0; i < 6; i++)
      cluster(
        i % 3 ? 'pink' : 'lemon',
        x + scale * 0.31 * cos(i),
        scale * (0.97 + 0.1 * random()),
        z + scale * 0.31 * sin(i),
        scale * 0.74,
        scale * 0.97,
        i,
        random() - 0.5,
      )
  }
  planter(4.43, 9.48, 1.01, 1, true)
  planter(-4.15, 9.55, 1.13, -1)
  planter(19.6, 9.48, 0.89, -1)
  const leaves = bake()
  leaves.castShadow = true

  // Suspended glass bells share a ribbed shell. Suspended paper has its own
  // delayed response to the same breeze that moves the bell.
  const bellMetal = new T.MeshPhongMaterial({ color: 0xde9d44, specular: 0xffdda5, shininess: 52 })
  const bellGlass = new T.MeshPhongMaterial({
    color: 0xabcfee,
    emissive: 0x275069,
    transparent: true,
    opacity: 0.47,
    shininess: 72,
    specular: 0xffffff,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const enamel = new T.MeshPhongMaterial({ color: 0x205a76, emissive: 0x112233, side: T.DoubleSide })
  const shell = new T.LatheGeometry(
    [
      [0.097, -0.18],
      [0.116, -0.12],
      [0.127, -0.065],
      [0.112, -0.007],
      [0.081, 0.038],
      [0.044, 0.06],
      [0.008, 0.062],
    ].map((a) => new T.Vector2(...a)),
    24,
  )
  const ribs = new T.BufferGeometry()
  const wire = []
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6
    for (let j = 0; j < 8; j++) {
      for (const k of [j, j + 1]) {
        const b = k * 0.275
        const r = 0.014 + 0.113 * sin(b)
        wire.push(r * cos(a), 0.064 - 0.153 * (1 - cos(b)), r * sin(a))
      }
    }
  }
  ribs.setAttribute('position', new T.Float32BufferAttribute(wire, 3))
  const goldWire = new T.LineBasicMaterial({ color: 0xffe6a9 })
  const bells = []
  function hang(point, scale) {
    const joint = new T.Group()
    joint.position.copy(point)
    joint.scale.setScalar(scale)
    scene.add(joint)
    const add = (p, geo, material, y) => {
      const m = new T.Mesh(geo, material)
      m.position.y = y
      p.add(m)
      return m
    }
    add(joint, new T.CylinderGeometry(0.004, 0.004, 0.285, 6), bellMetal, -0.14)
    add(joint, new T.CylinderGeometry(0.022, 0.048, 0.052, 12), bellMetal, -0.267)
    const cap = add(joint, shell, bellGlass, -0.339)
    cap.add(new T.LineSegments(ribs, goldWire))
    for (const [y, r] of [
      [-0.357, 0.116],
      [-0.493, 0.108],
      [-0.518, 0.101],
    ])
      add(joint, new T.TorusGeometry(r, 0.007, 5, 22), bellMetal, y).rotation.x = pi / 2
    const pendant = new T.Group()
    pendant.position.y = -0.32
    joint.add(pendant)
    add(pendant, new T.CylinderGeometry(0.004, 0.004, 0.342, 6), bellMetal, -0.17)
    add(pendant, new T.SphereGeometry(0.037, 10, 8), bellMetal, -0.206)
    add(pendant, new T.PlaneGeometry(0.113, 0.269), enamel, -0.462)
    const motif = add(pendant, new T.PlaneGeometry(0.049, 0.049), bellMetal, -0.427)
    motif.position.z = 0.002
    motif.rotation.z = pi / 4
    add(pendant, new T.BoxGeometry(0.114, 0.012, 0.004), bellMetal, -0.569)
    bells.push({ joint, pendant })
  }
  anchors.forEach((v, i) => hang(v, i === 0 ? 1.12 : 0.86))

  // A 72-second return journey including a short dwell at both stops.
  return (t) => {
    for (let i = 0; i < bells.length; i++) {
      const { joint, pendant } = bells[i]
      const gust = sin(t * 1.17 + i * 0.71) + 0.33 * cos(t * 3.02)
      joint.rotation.set(0.073 * gust, -0.82, 0.046 * sin(t * 2 + i))
      pendant.rotation.set(0.19 + 0.27 * gust, 0.18 * sin(t * 2.3 + i), 0.098 * sin(t * 1.8 + i))
    }
    return animateLine(t)
  }
}
