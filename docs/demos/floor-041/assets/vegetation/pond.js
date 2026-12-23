import * as T from '../../three.module.min.js'

// Lily rafts, lotus flowers and swans for still water.
const {sin, cos, sqrt, hypot, PI} = Math
function finish(position, normal, color) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
  if (color) g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.userData.smoothFinish = true
  return g
}
// Notched round leaves with a raised rim, packed by the golden angle.
function raft(count, shift) {
  const position = [], normal = []
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + shift, d = .62 * sqrt(i + .2), x = d * cos(a), z = d * sin(a)
    const r = .3 + .2 * sin(i * 7.7 + shift) ** 2, turn = i * 1.9, y = .004 * (i % 4)
    const at = (t, q, h) => [x + r * q * cos(turn + t), y + h, z + r * q * sin(turn + t)]
    for (let k = 0; k < 11; k++) {
      const t = .22 + k * (2 * PI - .44) / 11, u = .22 + (k + 1) * (2 * PI - .44) / 11
      const [m, n, p, q] = [at(t, .86, .012), at(u, .86, .012), at(t, 1, .045), at(u, 1, .045)]
      position.push(x, y, z, ...n, ...m, ...m, ...n, ...p, ...n, ...q, ...p)
      for (let v = 0; v < 9; v++) normal.push(.12 * cos(t), 1, .12 * sin(t))
    }
  }
  return finish(position, normal)
}
export const rafts = [raft(13, 0), raft(8, 1.3)]
export const lotus = (() => {
  const position = [], normal = []
  for (const [n, lean, h, w, shift] of [[8, .24, .1, .075, 0], [7, .15, .19, .065, .4], [5, .06, .23, .05, .9]]) for (let i = 0; i < n; i++) {
    const a = i * 2 * PI / n + shift, c = cos(a), s = sin(a)
    const at = (r, y, q) => [r * c - q * s, y, r * s + q * c]
    const [base, l, m, tip] = [at(.02, .02, 0), at(lean * .7, h * .55, -w), at(lean * .7, h * .55, w), at(lean, h, 0)]
    for (const f of [[base, l, m], [l, tip, m]]) for (const p of f) { position.push(...p); normal.push(-c * .3, .9, -s * .3) }
  }
  const g = finish(position, normal)
  // A petal is one sheet, lit like a leaf from either side.
  g.userData.workshop = 10
  return g
})()

const swan = (() => {
  const position = [], normal = [], color = [], ball = new T.IcosahedronGeometry(1, 2), p = ball.attributes.position
  const white = [.93, .92, .88], beak = [.86, .32, .06], dark = [.035, .035, .04]
  const add = (x, y, z, w, h, d, tone, tilt = 0) => {
    const c = cos(tilt), s = sin(tilt)
    for (let i = 0; i < p.count; i++) {
      const [a, b, e] = [p.getX(i), p.getY(i), p.getZ(i)], l = hypot(a / w, b / h, e / d)
      const [Y, Z, m, n] = [b * h, e * d, b / h / l, e / d / l]
      position.push(x + a * w, y + Y * c - Z * s, z + Y * s + Z * c)
      normal.push(a / w / l, m * c - n * s, m * s + n * c)
      color.push(...tone)
    }
  }
  add(0, .12, 0, .27, .22, .5, white)
  add(0, .27, -.5, .13, .07, .24, white, -.55)
  for (const s of [-1, 1]) { add(s * .19, .25, -.08, .1, .2, .44, white, -.16); add(s * .15, .34, -.3, .07, .11, .34, white, -.4) }
  // The neck rises in an S and carries the head forwards.
  const line = new T.CatmullRomCurve3([[.1, .3], [.22, .46], [.4, .57], [.58, .55], [.75, .46], [.92, .42], [1.05, .47], [1.08, .54]].map(([y, z]) => new T.Vector3(0, y, z)))
  const neck = new T.TubeGeometry(line, 18, 1, 9).toNonIndexed(), q = neck.attributes.position, n = neck.attributes.normal, t = neck.attributes.uv
  for (let i = 0; i < q.count; i++) {
    const k = [n.getX(i), n.getY(i), n.getZ(i)], r = .115 - .06 * sqrt(t.getX(i))
    position.push(...k.map((v, j) => q.array[3 * i + j] - v * (1 - r)))
    normal.push(...k)
    color.push(...white)
  }
  add(0, 1.07, .55, .075, .072, .11, white)
  add(0, 1.04, .69, .034, .026, .085, beak)
  add(0, 1.075, .635, .03, .035, .03, dark)
  for (const s of [-1, 1]) add(s * .062, 1.09, .59, .014, .014, .014, dark)
  return finish(position, normal, color)
})()

// Each bird follows its own circle: centre x, z, radius, phase; y is the water.
export function swans({scene, birds, level, clock, twilight, cityLight}) {
  if (!birds.length) return
  const geometry = swan.clone(), mat = new T.MeshLambertMaterial({vertexColors: true})
  geometry.setAttribute('course', new T.InstancedBufferAttribute(Float32Array.from(birds.flatMap(b => [b.x, b.z, b.r, b.phase])), 4))
  geometry.setAttribute('pace', new T.InstancedBufferAttribute(Float32Array.from(birds.flatMap(b => [b.speed, b.size])), 2))
  mat.onBeforeCompile = shader => {
    shader.uniforms.swanClock = clock
    shader.vertexShader = `attribute vec4 course;attribute vec2 pace;uniform float swanClock;varying vec3 swanPoint;
      vec3 swim(vec3 p,float a) { float c=cos(a),s=sin(a); return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); }
      ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `float way=course.w+swanClock*pace.x;
        #include <beginnormal_vertex>
        objectNormal=swim(objectNormal,way);`)
      .replace('#include <begin_vertex>', `vec3 bird=position*pace.y;
        bird.y+=.012*sin(swanClock*1.3+course.w*5.);
        bird.x+=.05*pace.y*sin(swanClock*.7+course.w*3.)*smoothstep(.5,1.,position.y);
        vec3 transformed=swim(bird,way)+vec3(course.x+course.z*cos(way),0.,course.y+course.z*sin(way));
        swanPoint=transformed+vec3(0.,${level.toFixed(2)},0.);`)
    // White plumage gathers what light the night sky has.
    shader.uniforms.swanDusk = twilight
    shader.fragmentShader = 'varying vec3 swanPoint;uniform float swanDusk;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.13,.17,.21)*swanDusk;')
    cityLight?.apply(shader, 'swanPoint', twilight)
  }
  const mesh = new T.InstancedMesh(geometry, mat, birds.length), m = new T.Matrix4()
  birds.forEach((_, i) => mesh.setMatrixAt(i, m))
  mesh.position.y = level
  mesh.name = 'Swans'
  const reach = Math.max(...birds.map(b => hypot(b.x - birds[0].x, b.z - birds[0].z) + b.r)) + 2
  mesh.boundingSphere = new T.Sphere(new T.Vector3(birds[0].x, 0, birds[0].z), reach)
  scene.add(mesh)
}
