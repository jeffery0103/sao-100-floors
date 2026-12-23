// Floor 049 3D: batched primitives, noise texture and the cold-valley material.
// three.js is passed in by the caller (never imported here) so tests can hand in a fake.
// Coordinates: y is up, one unit is one metre.

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * One 512x512 canvas holding multi-octave noise: random RGB images from 4x4 up to
 * size x size, each stretched to full size by bilinear smoothing and stacked.
 * R, G and B are independent noise fields, so one fetch gives three samples.
 * Wrapping is RepeatWrapping, but the stretch is not wrap-aware: a faint seam can show every tile.
 */
export function makeNoiseTexture(THREE, opts = {}) {
  const { size = 512, seed = 49 } = opts
  const doc = opts.document ?? globalThis.document
  const random = mulberry32(seed)
  const make = (n) => {
    const c = doc.createElement('canvas')
    c.width = c.height = n
    return c
  }
  const canvas = make(size)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  for (let k = 4; k <= size; k *= 2) {
    const layer = make(k)
    const lctx = layer.getContext('2d')
    const img = lctx.createImageData(k, k)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = random() * 255
      img.data[i + 1] = random() * 255
      img.data[i + 2] = random() * 255
      img.data[i + 3] = 255
    }
    lctx.putImageData(img, 0, 0)
    ctx.globalAlpha = k === 4 ? 1 : 0.3
    ctx.drawImage(layer, 0, 0, size, size)
  }
  ctx.globalAlpha = 1
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

/**
 * Collects boxes, cylinders, balls ... as (matrix, colour) records, then flush() turns them into
 * InstancedMeshes grouped by geometry and by a chunk x chunk square on the ground, so frustum
 * culling works per chunk instead of per scene.
 */
export function createBatcher(THREE) {
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    ball: new THREE.SphereGeometry(1, 10, 7),
    rock: new THREE.DodecahedronGeometry(1, 0),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    cone: new THREE.ConeGeometry(1, 1, 10),
  }
  const up = new THREE.Vector3(0, 1, 0)
  const scratch = {
    pos: new THREE.Vector3(),
    scale: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    euler: new THREE.Euler(),
  }
  const queue = Object.fromEntries(Object.keys(geometries).map((k) => [k, []]))
  let total = 0

  function add(kind, colour, matrix) {
    queue[kind].push({ matrix, colour: new THREE.Color(colour), x: matrix.elements[12], z: matrix.elements[14] })
    total++
  }

  function place(kind, colour, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    scratch.pos.set(x, y, z)
    scratch.scale.set(sx, sy, sz)
    scratch.quat.setFromEuler(scratch.euler.set(rx, ry, rz))
    add(kind, colour, new THREE.Matrix4().compose(scratch.pos, scratch.quat, scratch.scale))
  }

  const box = (colour, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) =>
    place('box', colour, x, y, z, sx, sy, sz, rx, ry, rz)
  // (x, y, z) is the centre of the cylinder, not the foot.
  const cyl = (x, y, z, radius, height, colour) => place('cyl', colour, x, y, z, radius, height, radius)
  const ball = (colour, x, y, z, radius) => place('ball', colour, x, y, z, radius, radius, radius)
  const rock = (colour, x, y, z, radius, ry = 0) => place('rock', colour, x, y, z, radius, radius, radius, 0, ry, 0)
  const cone = (colour, x, y, z, radius, height) => place('cone', colour, x, y, z, radius, height, radius)

  function rod(a, b, width, colour) {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    const dir = to.clone().sub(from)
    const length = dir.length()
    if (length === 0) return
    scratch.quat.setFromUnitVectors(up, dir.divideScalar(length))
    scratch.scale.set(width, length, width)
    add('cyl', colour, new THREE.Matrix4().compose(from.lerp(to, 0.5), scratch.quat, scratch.scale))
  }

  // Half circle in the XY plane at depth z, built from `segments` short boxes.
  function arch(colour, cx, cy, cz, radius, thickness, segments = 12) {
    const segLength = ((Math.PI * radius) / segments) * 1.08
    for (let i = 0; i < segments; i++) {
      const a = ((i + 0.5) * Math.PI) / segments
      box(colour, cx + radius * Math.cos(a), cy + radius * Math.sin(a), cz, thickness, segLength, thickness * 1.3, 0, 0, a)
    }
  }

  function flush(scene, material, opts = {}) {
    const { chunk = 32, castShadow = true, receiveShadow = true } = opts
    const meshes = []
    for (const [kind, items] of Object.entries(queue)) {
      const cells = new Map()
      for (const item of items) {
        const key = Math.floor(item.x / chunk) + ':' + Math.floor(item.z / chunk)
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(item)
      }
      for (const cell of cells.values()) {
        const mesh = new THREE.InstancedMesh(geometries[kind], material, cell.length)
        cell.forEach((item, i) => {
          mesh.setMatrixAt(i, item.matrix)
          mesh.setColorAt(i, item.colour)
        })
        mesh.computeBoundingSphere()
        mesh.matrixAutoUpdate = false
        mesh.castShadow = castShadow
        mesh.receiveShadow = receiveShadow
        scene.add(mesh)
        meshes.push(mesh)
      }
      items.length = 0
    }
    total = 0
    return meshes
  }

  return { box, cyl, ball, rock, cone, rod, arch, flush, count: () => total, geometries }
}

/**
 * Lambert material with world-space noise (rock grain, damp patches, cold tint).
 * uniforms.noon is an optional shared {value: 0..1}; 1 = direct noon, which dries and warms the stone a little.
 * Pass the same object to every material so the light loop changes the whole scene at once.
 * Works on InstancedMesh (world position uses instanceMatrix, so scaling an instance does not stretch the grain)
 * and on plain meshes. With plain vertex-coloured meshes, set vertexColors = true on a clone.
 */
export function makeValleyMaterial(THREE, noiseTex, uniforms = {}) {
  const shared = { noon: uniforms.noon ?? { value: 0 } }
  const material = new THREE.MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: noiseTex }
    shader.uniforms.uNoon = shared.noon
    shader.vertexShader =
      'varying vec3 vWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWorld = (modelMatrix * wp4).xyz;`,
      )
    shader.fragmentShader =
      'uniform sampler2D uNoise; uniform float uNoon; varying vec3 vWorld;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wp = vWorld;
        vec2 uvw = vec2(wp.x + 0.47 * wp.z, wp.y + 0.37 * wp.z + 0.2 * wp.x);
        float grain = texture2D(uNoise, uvw * 0.35).g - 0.5;
        vec3 mid = texture2D(uNoise, uvw * 0.045).rgb - 0.5;
        float broad = texture2D(uNoise, uvw * 0.006).b - 0.5;
        // damp: wetter near the valley floor and where seeps cross the wall
        float low = 1.0 - smoothstep(2.0, 70.0, wp.y);
        float seep = smoothstep(0.02, 0.2, mid.b + broad * 0.6) * (1.0 - smoothstep(0.0, 260.0, wp.y));
        float wet = clamp(low * 0.65 + seep * 0.5, 0.0, 1.0) * (1.0 - 0.45 * uNoon);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.58, 0.72), wet);
        // crevices go dark and slightly green, flecks lift the stone
        float crack = smoothstep(0.1, 0.32, -(grain + mid.r * 0.6));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.55, 0.5), crack * 0.7);
        diffuseColor.rgb *= 1.0 + grain * 0.75 + mid.g * 0.5 + broad * 0.35;
        diffuseColor.rgb *= vec3(0.86, 0.93, 1.05) * (0.9 + 0.1 * uNoon);`,
      )
  }
  material.customProgramCacheKey = () => 'valley049'
  material.userData.uniforms = shared
  return material
}
