import * as T from './three.module.min.js'
import { blow } from './assets/wind.js'

// Grass and wild flowers around the camera. Each tile of the meadow is planted
// from its own seed, so a lawn looks the same every time someone walks past.
const tile = 6, radius = 32, step = .43, side = Math.floor(tile / step)
const {floor, sin, cos, hypot, PI} = Math

function blades() {
  const position = [], normal = []
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39996 + .3, lean = .2 + .1 * sin(i * 3.1), h = .72 + .28 * sin(i * 5.7), w = .034
    const root = .14 * ((i * .618) % 1) + .03, dx = cos(a), dz = sin(a)
    const at = (t, s) => [dx * (root + lean * t * t) - dz * w * s, h * t, dz * (root + lean * t * t) + dx * w * s]
    const [p, q, r, s, tip] = [at(0, 1), at(0, -1), at(.5, .85), at(.5, -.85), at(1, 0)]
    for (const v of [p, q, r, r, q, s, r, s, tip]) { position.push(...v); normal.push(.25 * dx, 1, .25 * dz) }
  }
  return [position, normal]
}
// Three stems with open heads. The heads sit above a quarter of the height.
function flower() {
  const position = [], normal = []
  const add = (...points) => { for (const p of points) { position.push(...p); normal.push(0, 1, 0) } }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2, x = .13 * cos(a), z = .13 * sin(a), h = .74 + .26 * sin(i * 2.6 + 1)
    add([x - .008, 0, z], [x + .008, 0, z], [x * 1.4, h, z * 1.4])
    for (let k = 0; k < 5; k++) {
      const p = k * 2 * PI / 5 + i, q = p + 1.05, r = .062
      add([x * 1.4, h, z * 1.4], [x * 1.4 + r * cos(q), h + .045, z * 1.4 + r * sin(q)], [x * 1.4 + r * cos(p), h + .045, z * 1.4 + r * sin(p)])
    }
  }
  return [position, normal]
}
function geometry([position, normal]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  return g
}
function material(cityLight, twilight, bloom) {
  const mat = new T.MeshLambertMaterial({side: T.DoubleSide})
  mat.onBeforeCompile = shader => {
    blow(shader)
    shader.vertexShader = 'varying float bladeHeight;varying vec3 bladePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        vec3 site=instanceMatrix[3].xyz;
        bladeHeight=position.y;
        // Blades sink into the lawn at the edge of the planted ring.
        transformed*=1.-smoothstep(${(radius - 11).toFixed(1)},${(radius - 1).toFixed(1)},distance(site,cameraPosition));
        // Tufts lie down as a gust front passes and tremble on their own between gusts.
        float gust=gustAt(site.xz), own=site.x*5.1+site.z*7.3;
        vec2 push=windWay*(.26*gust*gust-.03)+vec2(sin(windClock*2.7+own),cos(windClock*2.2+own*1.3))*(.02+.05*gust);
        // Sunken blades at the rim have no length, so only the full ones bend.
        transformed.xz+=(transpose(mat2(normalize(instanceMatrix[0].xz),normalize(instanceMatrix[2].xz)))*push)*position.y*position.y;
        bladePoint=(instanceMatrix*vec4(transformed,1.)).xyz;
      `)
    shader.fragmentShader = 'varying float bladeHeight;varying vec3 bladePoint;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${bloom ? 'diffuseColor.rgb=mix(vec3(.09,.17,.035),diffuseColor.rgb,smoothstep(.40,.44,bladeHeight));' :
    'diffuseColor.rgb*=mix(vec3(.8,.84,.74),vec3(1.62,1.5,1.),bladeHeight);'}`)
    cityLight?.apply(shader, 'bladePoint', twilight)
  }
  return mat
}

export function createMeadow({scene, cityLight, twilight, lawn, height, tone}) {
  const span = 2 * Math.ceil(radius / tile) + 1, slots = span * span, room = side * side
  const parts = [[blades(), room, false], [flower(), 26, true]].map(([shape, each, bloom]) => {
    const mesh = new T.InstancedMesh(geometry(shape), material(cityLight, twilight, bloom), slots * each)
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(slots * each * 3), 3)
    mesh.instanceMatrix.array.fill(0)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.name = bloom ? 'Meadow flowers' : 'Meadow grass'
    scene.add(mesh)
    return {mesh, each}
  })
  const held = Array(slots).fill(''), m = new T.Matrix4(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0)
  const lean = new T.Quaternion(), slope = new T.Vector3()
  const at = new T.Vector3(), size = new T.Vector3(), tint = new T.Color()
  const petals = [0xf7f3e6, 0xf2c438, 0xd9432f, 0x6f7fd8, 0xe58ab4].map(c => new T.Color(c))
  function plant(slot, u, v) {
    let seed = ((u + 97) * 7919 + (v + 131) * 104729) % 2147483646 + 1
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
    const used = [0, 0]
    const put = (kind, x, z, s, h, color) => {
      const {mesh, each} = parts[kind]
      if (used[kind] >= each) return
      const k = slot * each + used[kind]++
      // Growth leans out from a bank, so it takes the same light as the ground.
      const y = height(x, z), dx = (height(x + .4, z) - y) * 2.5, dz = (height(x, z + .4) - y) * 2.5, steep = Math.min(1, hypot(dx, dz))
      lean.setFromUnitVectors(up, slope.set(-.8 * dx, 1, -.8 * dz).normalize())
      m.compose(at.set(x, y - .03, z), turn.setFromAxisAngle(up, random() * 6.28).premultiply(lean), size.set(s * (1 + .35 * steep), h * (1 + .35 * steep), s * (1 + .35 * steep)))
      mesh.setMatrixAt(k, m)
      mesh.setColorAt(k, color)
    }
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
      const x = u * tile + (i + random()) * step, z = v * tile + (j + random()) * step
      const lush = .5 + .5 * sin(x * .13 + 2 * sin(z * .09)) * cos(z * .11 - x * .05), roll = random(), wild = lawn(x, z)
      if (!wild || roll > .66 + .34 * lush) continue
      const s = 1.15 + random() * .75
      tone(x, z, tint).multiplyScalar(.86 + .3 * random())
      put(0, x, z, s, (.2 + .3 * lush * random() + .1 * random()) * wild, tint)
      const drift = sin(x * .19 + 1.3 * sin(z * .13)) * sin(z * .17 + 2.1)
      if (drift > .34 && random() < .34) {
        const colour = petals[(floor(x / 23) * 3 + floor(z / 19) * 5 + (random() < .2 ? 1 : 0) + 500) % petals.length]
        put(1, x + .1, z, .8 + random() * .4, .26 + .16 * random(), colour)
      }
    }
    for (const [kind, {mesh, each}] of parts.entries()) {
      mesh.instanceMatrix.array.fill(0, 16 * (slot * each + used[kind]), 16 * (slot + 1) * each)
      mesh.instanceMatrix.addUpdateRange(16 * slot * each, 16 * each)
      mesh.instanceColor.addUpdateRange(3 * slot * each, 3 * each)
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
  }
  let current = ''
  const queue = []
  return {
    meshes: parts.map(part => part.mesh),
    // A few tiles per frame keep the walk smooth. The first call plants them all.
    update({position: {x, y, z}}) {
      const a = floor(x / tile), b = floor(z / tile), near = Math.abs(y - height(x, z)) < radius + 6
      for (const {mesh} of parts) mesh.visible = near
      if (!near) return
      const first = !current
      if (current !== a + ',' + b) {
        current = a + ',' + b
        queue.length = 0
        const half = (span - 1) / 2
        for (let i = -half; i <= half; i++) for (let j = -half; j <= half; j++) {
          const u = a + i, v = b + j, slot = ((u % span + span) % span) * span + (v % span + span) % span
          if (held[slot] !== u + ',' + v) queue.push([hypot(i, j), slot, u, v])
        }
        queue.sort((p, q) => q[0] - p[0])
      }
      for (let n = first || queue.length > 60 ? queue.length : 3; n > 0 && queue.length; n--) {
        const [, slot, u, v] = queue.pop()
        held[slot] = u + ',' + v
        plant(slot, u, v)
      }
    },
  }
}
