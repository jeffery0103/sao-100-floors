import { reeds, rushes } from './assets/vegetation/bushes.js'
// The mill stream from Mirror Lake to the harbour. The curve and the lake
// outline match coast-plan.svg. Water levels only ever fall towards the sea.
const curves = [
  [138, -127, 140, -110, 160, -108, 142, -93],
  [142, -93, 124, -78, 126.5, -86, 126, -75],
  [126, -75, 125.5, -64, 129, -44, 113, -29],
  [113, -29, 105, -21.5, 114, -4, 97, 9],
  [97, 9, 92.33, 12, 87.67, 15, 83, 18],
]
const lakePath = [
  [116, -141, 113, -153, 116, -159], [116, -159, 119, -165, 128.5, -164],
  [128.5, -164, 138, -163, 146, -171.5], [146, -171.5, 154, -180, 163, -174.25],
  [163, -174.25, 172, -168.5, 182.5, -164.75], [182.5, -164.75, 193, -161, 194.5, -153.5],
  [194.5, -153.5, 196, -146, 190, -139.5], [190, -139.5, 184, -133, 181.5, -124],
  [181.5, -124, 179, -115, 171, -113.5], [171, -113.5, 163, -112, 156.5, -118],
  [156.5, -118, 150, -124, 142.5, -123.75], [142.5, -123.75, 135, -123.5, 127, -126.25],
  [127, -126.25, 119, -129, 116, -141],
]
export const riverHalf = 2.75, lakeLevel = 40.12
const seaLevel = -1.06, reach = 3.4
const clamp = t => Math.min(1, Math.max(0, t))
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }

const points = []
for (const [ax, az, bx, bz, cx, cz, dx, dz] of curves) for (let i = 0; i < 160; i++) {
  const t = i / 160, u = 1 - t
  points.push([u ** 3 * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t ** 3 * dx,
    u ** 3 * az + 3 * u * u * t * bz + 3 * u * t * t * cz + t ** 3 * dz])
}
// Even half-metre stations, so the flow keeps one speed along every bend.
const stations = [[...points[0]]]
let carry = 0
for (let i = 1; i < points.length; i++) {
  const [x, z] = points[i - 1], [u, v] = points[i], length = Math.hypot(u - x, v - z)
  let at = .5 - carry
  for (; at <= length; at += .5) stations.push([x + (u - x) * at / length, z + (v - z) * at / length])
  carry = length - at + .5
}
stations.forEach((p, i) => {
  const a = stations[Math.max(0, i - 1)], b = stations[Math.min(stations.length - 1, i + 1)]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  p.push((b[0] - a[0]) / length, (b[1] - a[1]) / length)
})
const lake = lakePath.flatMap(([ax, az, bx, bz, cx, cz]) => Array.from({length: 12}, (_, i) => {
  const t = i / 12, u = 1 - t
  return [u * u * ax + 2 * u * t * bx + t * t * cx, u * u * az + 2 * u * t * bz + t * t * cz]
}))

const cells = new Map(), key = (x, z) => Math.floor(x / 8) * 512 + Math.floor(z / 8)
stations.forEach(([x, z], i) => {
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
    const id = key(x + 8 * u, z + 8 * v)
    if (!cells.has(id)) cells.set(id, [])
    cells.get(id).push(i)
  }
})
function nearest(x, z) {
  let best = 64, index = -1
  for (const i of cells.get(key(x, z)) ?? []) {
    const d = (x - stations[i][0]) ** 2 + (z - stations[i][1]) ** 2
    if (d < best) { best = d; index = i }
  }
  if (index < 0) return null
  // Refine along the tangent, so the bank does not step between stations.
  const [sx, sz, dx, dz] = stations[index], along = (x - sx) * dx + (z - sz) * dz
  return {s: Math.min(stations.length - 1, Math.max(0, index + 2 * along)), d: Math.abs((z - sz) * dx - (x - sx) * dz)}
}
// Metres inside the lake outline, or a negative distance to it.
export function lakeDepth(x, z) {
  if (x < 104 || x > 204 || z < -182 || z > -104) return -99
  let inside = false, best = Infinity
  for (let i = 0; i < lake.length; i++) {
    const [ax, az] = lake[i], [bx, bz] = lake[(i + 1) % lake.length]
    if (az > z !== bz > z && x < ax + (z - az) * (bx - ax) / (bz - az)) inside = !inside
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
  }
  return inside ? best : -best
}
// The stream leaves the lake through a funnel.
const flare = stations.map(([x, z]) => 2.3 * smooth((lakeDepth(x, z) + 6) / 6))
// The brook that feeds the falls rises at a spring and ends at their lip.
const brookHalf = 1.55, brook = []
for (let i = 0; i <= 68; i++) {
  const t = Math.min(1, i / 52), u = 1 - t, down = Math.max(0, i - 52) / 16
  brook.push([u * u * 154 + 2 * u * t * 150.1 + t * t * 155 - down, -(u * u * 212.1 + 2 * u * t * 199.3 + t * t * 186) + 7.7 * down])
}
function brookAt(x, z) {
  if (x < 144 || x > 163 || z < -218 || z > -176) return null
  let best = 99, index = 0
  brook.forEach(([u, v], i) => { const d = Math.hypot(x - u, z - v); if (d < best) { best = d; index = i } })
  return {i: index, d: best}
}
export const riverDistance = (x, z) => Math.min((nearest(x, z)?.d ?? 99) - riverHalf, -lakeDepth(x, z), (brookAt(x, z)?.d ?? 99) - brookHalf)

export function createRiver(base, bridges = []) {
  // Take the lowest ground across the channel, then never let it rise again.
  const levels = stations.map(([x, z, dx, dz]) => lakeDepth(x, z) > .4 ? lakeLevel :
    Math.max(seaLevel, Math.min(...[-2.75, -1.4, 0, 1.4, 2.75].map(v => base(x - dz * v, z + dx * v))) - .55))
  for (let i = 1; i < levels.length; i++) levels[i] = Math.min(levels[i], levels[i - 1])
  let eased = levels.map((_, i) => {
    let sum = 0, count = 0
    for (let j = Math.max(0, i - 6); j <= Math.min(levels.length - 1, i + 6); j++) { sum += levels[j]; count++ }
    return sum / count
  })
  eased = eased.map((level, i) => Math.min(level, levels[i] + .25))
  for (let i = 1; i < eased.length; i++) eased[i] = Math.min(eased[i], eased[i - 1])
  // The stream runs level below a footbridge, so a fall never lands on its deck.
  for (const [x, z, u, v] of bridges) {
    const length = Math.hypot(u - x, v - z)
    let best = 1.5, at = -1
    stations.forEach(([a, b], i) => {
      const t = clamp(((a - x) * (u - x) + (b - z) * (v - z)) / length ** 2), d = Math.hypot(a - x - t * (u - x), b - z - t * (v - z))
      if (d < best) { best = d; at = i }
    })
    if (at < 0) continue
    const low = eased[Math.min(eased.length - 1, at + 6)]
    for (let i = Math.max(0, at - 6); i < at + 6; i++) if (i < eased.length) eased[i] = Math.min(eased[i], low)
  }
  // Break a steep run into short falls with a level pool below each one.
  const drops = []
  for (let i = 0; i < eased.length;) {
    if (eased[i] - eased[Math.min(eased.length - 1, i + 8)] < 1.15) { i++; continue }
    let end = i
    while (end < eased.length - 1 && end - i < 13 && eased[i] - eased[end] < 3) end++
    const top = eased[i], low = eased[end]
    if (top - low < .8) { i = end + 1; continue }
    for (let j = i; j <= end; j++) eased[j] = top + (low - top) * smooth((j - i) / 3)
    drops.push({i: i + 3, height: top - low})
    i = end
  }
  const level = s => {
    const i = Math.floor(s), t = s - i
    return eased[i] + ((eased[i + 1] ?? eased[i]) - eased[i]) * t
  }
  // Lay the brook from the lip upwards, a little below the ground beside it.
  const brookLevels = brook.map(([x, z]) => Math.min(base(x - 3, z), base(x, z), base(x + 3, z)) - .42)
  brookLevels[brook.length - 1] = 52.34
  for (let i = brook.length - 2; i >= 0; i--) brookLevels[i] = Math.min(brookLevels[i + 1] + .16, Math.max(brookLevels[i + 1] + .004, brookLevels[i]))
  function height(x, z) {
    let y = base(x, z)
    const spring = brookAt(x, z)
    if (spring && spring.d < brookHalf + 2.3 && z < -178.6) {
      const w = brookLevels[spring.i]
      return spring.d < brookHalf ? w - .55 + .67 * smooth((spring.d - .5) / (brookHalf - .5)) :
        w + .12 + (y - w - .12) * smooth((spring.d - brookHalf) / 2.3)
    }
    const depth = lakeDepth(x, z)
    if (depth > -1) y = Math.min(y, lakeLevel + .25 - 1.5 * smooth((depth + .6) / 3.4))
    const near = nearest(x, z)
    if (!near || near.d > riverHalf + reach || depth > -.6 && near.d > riverHalf) return y
    const w = level(near.s), half = riverHalf + flare[Math.round(near.s)]
    if (near.d <= half) return Math.min(y, w - .85 + .97 * smooth((near.d - half + 1.65) / 1.65))
    return w + .12 + (Math.max(y, w + .3) - w - .12) * smooth((near.d - half) / reach)
  }
  return {height, stations, levels: eased, drops, lake, brookLevels}
}

// The surface is a ribbon with its own metres along and across the stream, so
// ripples follow the bends. The bed and the banks stay part of the terrain.
export function riverWater({T, scene, river, clock, noise, twilight, cityLight}) {
  const {stations, levels, lake} = river
  const position = [], flow = [], index = [], across = 10
  let first = 0
  while (lakeDepth(...stations[first]) > 0) first++
  first = Math.max(0, first - 8)
  for (let i = first; i < stations.length; i++) {
    const [x, z, dx, dz] = stations[i]
    const fall = Math.max(0, levels[Math.max(0, i - 1)] - levels[Math.min(levels.length - 1, i + 1)])
    // Foam gathers just below each drop and thins out through the pool.
    let foam = 0
    for (const drop of river.drops) {
      const past = (i - drop.i) * .5
      if (past > -2 && past < 5) foam = Math.max(foam, Math.min(1, drop.height / 2) * (past < 0 ? 1 + past / 2 : 1 - past / 5))
    }
    for (let k = 0; k <= across; k++) {
      const v = (k / across * 2 - 1) * (riverHalf + .3), wide = v * (1 + flare[i] / riverHalf)
      position.push(x - dz * wide, levels[i] - (i < first + 9 ? .015 : 0), z + dx * wide)
      // A negative last value fades the ribbon into the lake.
      flow.push(i * .5, v, Math.min(1, fall * 1.4), i < first + 7 ? (i - first) / 7 - 1 : foam)
      if (i > first && k) {
        const a = position.length / 3 - 1, b = a - across - 1
        index.push(b - 1, a - 1, a, b - 1, a, b)
      }
    }
  }
  for (const [i, [x, z]] of brook.entries()) {
    const [u, v] = brook[Math.max(0, i - 1)], [p, q] = brook[Math.min(brook.length - 1, i + 1)], length = Math.hypot(p - u, q - v)
    const dx = (p - u) / length, dz = (q - v) / length, wide = brookHalf + .2 + 1.6 * smooth((i - 56) / 12)
    for (let k = 0; k <= across; k++) {
      const v = (k / across * 2 - 1) * wide
      position.push(x - dz * v, river.brookLevels[i], z + dx * v)
      flow.push(i * .5, v, .03 + .5 * smooth((i - 58) / 10), .45 * smooth((i - 60) / 8))
      if (i && k) {
        const a = position.length / 3 - 1, b = a - across - 1
        index.push(b - 1, a - 1, a, b - 1, a, b)
      }
    }
  }
  // Rings follow the outline inwards, so the water can tell deep from shallow.
  const rings = [1.006, .985, .955, .91, .84, .72, .5, 0], [mx, mz] = [155, -146]
  const start = position.length / 3
  for (const [r, f] of rings.entries()) for (const [i, [x, z]] of lake.entries()) {
    const u = mx + (x - mx) * f, v = mz + (z - mz) * f
    position.push(u, lakeLevel, v)
    // The lap of the shore stops at the mouth of the stream.
    const mouth = nearest(u, v)
    flow.push(lakeDepth(u, v), mouth ? smooth(1 - (mouth.d - riverHalf - 1.4) / 2) : 0, -1, 0)
    if (!r) continue
    const a = start + r * lake.length + i, b = start + r * lake.length + (i + 1) % lake.length
    index.push(a - lake.length, b - lake.length, a, b - lake.length, b, a)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4))
  geometry.setIndex(index)
  const material = new T.MeshStandardMaterial({color: 0xffffff, roughness: .16, metalness: 0, transparent: true, depthWrite: false, side: T.DoubleSide})
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {riverTime: clock, riverNoise: {value: noise}, riverDusk: twilight})
    shader.vertexShader = 'attribute vec4 flow;varying vec4 stream;varying vec3 riverPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n stream=flow;riverPoint=position;')
    shader.fragmentShader = `
      varying vec4 stream;varying vec3 riverPoint;
      uniform float riverTime,riverDusk;uniform sampler2D riverNoise;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      bool still=stream.z<-.5;
      float rush=still ? 0. : stream.z, side=still ? 0. : abs(stream.y)/${riverHalf.toFixed(2)};
      // Two layers drift past each other. Fast water stretches them lengthwise.
      float speed=still ? .12 : 1.1;
      vec2 course=still ? riverPoint.xz : vec2(stream.y,stream.x);
      vec2 stretch=mix(vec2(.11,.085),vec2(.23,.035),rush);
      vec3 ripplesA=texture2D(riverNoise,course*stretch-vec2(0.,riverTime*speed*stretch.y)).rgb-.5;
      vec3 ripplesB=texture2D(riverNoise,course*stretch*2.3+vec2(.37,-riverTime*speed*1.45*stretch.y*2.3)).rgb-.5;
      vec2 chop=ripplesA.rg+.6*ripplesB.gb;
      float shallow=still ? 1.-smoothstep(.2,4.6,stream.x+ripplesA.b*2.) : smoothstep(.45,1.,side+ripplesA.b*.3);
      vec3 body=mix(vec3(.016,.27,.31),vec3(.08,.42,.39),shallow);
      body+=vec3(.05,.17,.165)*(ripplesA.g+ripplesB.r);
      float lace=smoothstep(.05,.24,ripplesB.g+.7*ripplesA.b);
      float edge=still ? 0. : smoothstep(.83,1.,side+.22*ripplesB.r)*.34;
      float foam=clamp(rush*(.8+lace*.5+ripplesA.r)+max(0.,stream.w)*(lace*1.2+.4)+edge*(.4+lace),0.,1.);
      if(still) {
        // Small waves lap the shore, and the deep middle turns blue.
        body=mix(body,vec3(.012,.16,.30),smoothstep(3.,17.,stream.x));
        float lap=stream.x-.75-.16*sin(riverTime*.7+ripplesA.r*5.);
        foam=.55*(1.-smoothstep(.0,.2,abs(lap)))*(.35+lace)*(1.-stream.y);
      }
      // At night the lake answers the dark sky, as the sea does.
      body*=mix(vec3(1.),still ? vec3(.5,.6,.78) : vec3(.5,.55,.66),riverDusk);
      diffuseColor.rgb=mix(body,vec3(.82,.93,.94),foam);
      diffuseColor.a=mix(mix(.95,.62,shallow),.97,foam);
      // Thin water at the rim lets the wet bank through and hides its facets.
      diffuseColor.a*=still ? smoothstep(-.05,.65,stream.x) : (1.-smoothstep(.74,.98,side)*(1.-.75*rush))*(1.+min(0.,stream.w));
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal=normalize(normal+(viewMatrix*vec4(chop.x,0.,chop.y,0.)).xyz*mix(.2,.5,rush));
    `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.8,foam);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*(.05+.17*foam)+riverDusk*(vec3(.012,.085,.13)*(.8+chop.x+chop.y)*(stream.z<-.5 ? .5 : .6)+vec3(.05,.10,.13)*foam);
        if(stream.z<-.5) {
          // A low view mirrors the bright band of sky above the hills.
          float graze=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6);
          vec3 horizon=mix(vec3(.23,.46,.66),vec3(.026,.17,.25),riverDusk);
          totalEmissiveRadiance+=horizon*graze*mix(.42,.85,riverDusk)*(1.-foam)*(.85+.6*chop.x);
        }`)
    cityLight?.apply(shader, 'riverPoint', twilight)
  }
  const water = new T.Mesh(geometry, material)
  water.name = 'Mill stream'
  water.receiveShadow = true
  water.renderOrder = 1
  scene.add(water)
  return water
}

// Boulders hold the outside of each bend and frame every fall. Reeds and
// flowers fill the quiet stretches between them.
export function dressBanks({kit, batch, river, elevation, clear, plant}) {
  const {obj, cluster} = batch
  let seed = 7717, count = 0
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const {stations, levels, drops} = river
  const at = (i, v) => {
    const [x, z, dx, dz] = stations[Math.min(stations.length - 1, Math.max(0, i))]
    return [x - dz * v, z + dx * v]
  }
  for (let i = 16; i < stations.length; i += 2) for (const side of [-1, 1]) {
    if (levels[i] >= lakeLevel - .02) continue
    const out = riverHalf + .1 + random() * 1.1, [x, z] = at(i, side * out), roll = random()
    if (!clear(x, z, .5)) continue
    const y = elevation(x, z), a = random() * Math.PI * 2
    if (roll < .42) {
      const r = .28 + random() * random() * .85
      kit.rock(x, y - .12 * r, z, r, .6 + random() * .45, a)
      count++
    } else if (roll < .74) {
      for (let k = 0; k < 3; k++) {
        const s = .5 + random() * .55
        const u = x + (random() - .5) * .9, v = z + (random() - .5) * .9, h = .75 + s * .6, tint = [0x3f7040, 0x5b8a3f, 0x7c9a4a][k % 3]
        obj(reeds, tint, u, y - .06, v, h, h, h, 0, a + k)
        if (k === 1) obj(rushes, 0x6b4028, u, y - .06, v, h, h, h, 0, a)
      }
    } else if (roll < .86) cluster(roll < .8 ? 'grove' : 'pink', x, y + .35, z, 1.6, 1.4, 0, a, -1.4)
  }
  for (const {i, height} of drops) for (const side of [-1, 1]) {
    const [x, z] = at(i - 2, side * (riverHalf - .1)), r = .75 + random() * .5
    kit.rock(x, levels[Math.max(0, i - 3)] - .7, z, r, 1.15 + random() * .35, random() * 6)
    const [u, v] = at(i, side * (riverHalf + .1))
    kit.rock(u, levels[i] - .35, v, r * .8, .9 + height * .12, random() * 6)
    // One low boulder splits the lip, so a fall never reads as a flat sheet.
    if (side > 0) {
      const [m, n] = at(i - 3, (random() - .5) * 2.4)
      kit.rock(m, levels[Math.max(0, i - 4)] - .55, n, .55, 1.15, random() * 6)
    }
    count += 2
  }
  for (let i = 40; i < stations.length; i += 23) {
    const [x, z] = at(i, (i % 2 ? 1 : -1) * (riverHalf + 2.6 + random()))
    if (levels[i] < lakeLevel - .02 && clear(x, z, 1.5)) plant('oak', x, elevation(x, z) - .1, z, .55 + random() * .35)
  }
  // Stones and reeds along the brook, and a ring of boulders round its spring.
  for (let i = 3; i < brook.length - 10; i += 2) for (const side of [-1, 1]) {
    const [x, z] = brook[i], [u, v] = brook[i + 1], length = Math.hypot(u - x, v - z), out = side * (brookHalf + .15 + random() * .7)
    const X = x - (v - z) / length * out, Z = z + (u - x) / length * out, roll = random()
    if (Math.abs(Z + 186.3) < 3.4) continue
    const y = elevation(X, Z)
    if (roll < .45) kit.rock(X, y - .08, Z, .2 + random() * .45, .6 + random() * .4, random() * 6)
    else if (roll < .85) for (let k = 0; k < 3; k++) {
      const h = .7 + random() * .5, m = X + (random() - .5) * .7, n = Z + (random() - .5) * .7
      obj(reeds, [0x3f7040, 0x5b8a3f, 0x7c9a4a][k], m, y - .06, n, h, h, h, 0, random() * 6)
      if (k === 1) obj(rushes, 0x6b4028, m, y - .06, n, h, h, h, 0, random() * 6)
    }
  }
  for (let k = 0; k < 7; k++) {
    const a = 2.1 + k * .7, x = brook[0][0] + 2 * Math.sin(a), z = brook[0][1] + 1.7 * Math.cos(a)
    kit.rock(x, elevation(x, z) - .3, z, .7 + random() * .6, .8 + random() * .5, a)
  }
  return count
}
