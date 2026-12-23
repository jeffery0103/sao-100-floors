// The air over Whitecat Coast, in layers from the ground up: pollen and fireflies at head
// height, swifts darting over the roofs, gull flocks over the harbour and the wharf, a few
// gulls soaring high above the town, a far flock over the south hills, and faint aether sparkles
// highest of all. Everything moves as a function of time, so nothing is stored per frame.
import { mulberry } from './cats.js'
import {nightfall} from './night.js'

const { sin, cos, PI: pi } = Math

export function buildAir({ T, scene, cam, renderer, twilight }) {
  const rand = mulberry(4141041)
  const between = (a, b) => a + (b - a) * rand()

  // Gull: a soft body, a broad inner wing and a swept outer wing with a dark tip. The two
  // wing parts hinge separately, so a downstroke bends the wing like a real one.
  function surface(points, shades) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
    g.setAttribute('color', new T.Float32BufferAttribute(shades.flatMap((s) => [s, s, s]), 3))
    g.computeVertexNormals()
    return g
  }
  // Each wing is a thin fan of strips with a small camber, so it catches light.
  function wing(lead, trail, span, tipShade) {
    const points = [],
      shades = [],
      n = 5
    for (let k = 0; k < n; k++) {
      const u0 = k / n,
        u1 = (k + 1) / n
      const at = (u, edge) => {
        const [z0, z1] = edge
        return [span * u, 0.025 * sin(pi * u) * (edge === lead ? 1 : 0), z0 + (z1 - z0) * u]
      }
      const a = at(u0, lead),
        b = at(u1, lead),
        c = at(u1, trail),
        d = at(u0, trail)
      const s0 = 1 - (1 - tipShade) * u0 ** 3,
        s1 = 1 - (1 - tipShade) * u1 ** 3
      points.push(a, b, c, a, c, d)
      shades.push(s0, s1, s1, s0, s1, s0)
    }
    return surface(points, shades)
  }
  const innerSpan = 0.4
  const innerWing = wing([0.075, 0.055], [-0.13, -0.085], innerSpan, 1)
  const outerWing = wing([0.055, -0.13], [-0.085, -0.17], 0.5, 0.18)
  // Left wings are mirrored copies with the winding reversed, so both sides light alike.
  function mirror(g) {
    const m = g.clone()
    const p = m.attributes.position.array,
      c = m.attributes.color.array
    for (let i = 0; i < p.length; i += 3) p[i] = -p[i]
    for (const a of [p, c])
      for (let i = 0; i < a.length; i += 9)
        for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]]
    m.computeVertexNormals()
    return m
  }
  const gullBody = new T.SphereGeometry(1, 12, 8)
  gullBody.scale(0.062, 0.058, 0.25)
  gullBody.translate(0, 0, 0.02)
  const tail = new T.ConeGeometry(0.05, 0.16, 6)
  tail.rotateX(-pi / 2)
  tail.scale(1.3, 0.35, 1)
  tail.translate(0, 0, -0.27)
  const head = new T.SphereGeometry(0.05, 10, 8)
  head.translate(0, 0.03, 0.25)
  const beak = new T.ConeGeometry(0.014, 0.06, 5)
  beak.rotateX(pi / 2)
  beak.translate(0, 0.02, 0.32)
  const feather = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const plain = new T.MeshLambertMaterial({ side: T.DoubleSide })

  // Flocks: centre, radii, height, angular speed, bird count, size and how often they glide.
  const flocks = [
    { c: [13, 37], r: [33, 9], h: 7.5, w: 0.096, n: 9, size: 1, glide: 0.35 },
    { c: [-35, 31], r: [9, 6], h: 9.5, w: -0.16, n: 6, size: 0.95, glide: 0.4 },
    { c: [-12, 2], r: [34, 24], h: 25, w: 0.045, n: 5, size: 1.15, glide: 0.85 },
    { c: [-20, 70], r: [30, 8], h: 21, w: 0.07, n: 10, size: 0.9, glide: 0.3 },
  ]
  const gulls = []
  for (const f of flocks)
    for (let j = 0; j < f.n; j++)
      gulls.push({
        f,
        off: (j / f.n) * 2 * pi * 0.55 + between(-0.2, 0.2),
        lane: between(-0.12, 0.12),
        lift: between(-1.2, 1.6),
        beat: between(4.4, 5.6),
        phase: rand() * 2 * pi,
        size: f.size * between(0.88, 1.08),
        seed: rand() * 100,
      })
  const count = gulls.length
  const bodies = new T.InstancedMesh(gullBody, plain, count)
  const tails = new T.InstancedMesh(tail, plain, count)
  const heads = new T.InstancedMesh(head, plain, count)
  const beaks = new T.InstancedMesh(beak, plain, count)
  const inners = [mirror(innerWing), innerWing].map((g) => new T.InstancedMesh(g, feather, count))
  const outers = [mirror(outerWing), outerWing].map((g) => new T.InstancedMesh(g, feather, count))
  const white = new T.Color(0xfbfaf6),
    grey = new T.Color(0xd9dee4),
    yellow = new T.Color(0xf2b632)
  for (let i = 0; i < count; i++) {
    bodies.setColorAt(i, white)
    tails.setColorAt(i, white)
    heads.setColorAt(i, white)
    beaks.setColorAt(i, yellow)
    for (const k of [0, 1]) {
      inners[k].setColorAt(i, grey)
      outers[k].setColorAt(i, grey)
    }
  }
  for (const mesh of [bodies, tails, heads, beaks, ...inners, ...outers]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }

  // Swifts: small dark crescents that skim fast loops over the roofs.
  const swiftShape = surface(
    [
      [0, 0, 0.1],
      [-0.24, 0.02, -0.1],
      [-0.08, 0, -0.025],
      [0, 0, 0.1],
      [-0.08, 0, -0.025],
      [0, 0, -0.12],
      [0, 0, 0.1],
      [0, 0, -0.12],
      [0.08, 0, -0.025],
      [0, 0, 0.1],
      [0.08, 0, -0.025],
      [0.24, 0.02, -0.1],
    ],
    Array(12).fill(1),
  )
  const swiftHomes = [
    [0, -2, 6],
    [-20, -1, 7.5],
    [-45, 3, 12],
    [10, 0, 9],
    [40, 4, 7],
    [-41, 29, 7],
  ]
  const swifts = Array.from({ length: 14 }, (_, i) => {
    const [x, z, y] = swiftHomes[i % swiftHomes.length]
    return {
      x: x + between(-4, 4),
      z: z + between(-3, 3),
      y: y + between(-1, 2),
      r: between(3, 8),
      w: between(0.9, 1.5) * (rand() > 0.5 ? 1 : -1),
      p: rand() * 2 * pi,
      q: between(1.7, 2.6),
      seed: rand() * 50,
    }
  })
  const swiftMesh = new T.InstancedMesh(
    swiftShape,
    new T.MeshLambertMaterial({ color: 0x2c2a33, side: T.DoubleSide }),
    swifts.length,
  )
  swiftMesh.frustumCulled = false
  swiftMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(swiftMesh)

  // Point layers share one shader. Each point has a home in a box, drifts on two slow
  // waves, rises and wraps, and twinkles. Day and dusk set how strongly each layer shows.
  const scale = { value: 1 }
  const vertex = `
uniform float t,dusk,size,rise,sway,pulse,px;uniform vec3 lo,hi;
attribute vec4 seed;varying float glow;
void main(){
 vec3 span=hi-lo;
 float y=mod(seed.y*span.y+t*rise*(.4+seed.w),span.y);
 vec3 p=lo+vec3(seed.x*span.x,y,seed.z*span.z);
 p.x+=sway*sin(t*(.21+.3*seed.w)+seed.x*61.)+.4*sway*sin(t*.73+seed.z*37.);
 p.z+=sway*cos(t*(.17+.26*seed.w)+seed.z*53.);
 p.y+=.3*sway*sin(t*(.5+seed.w)+seed.x*29.);
 float f=y/span.y;
 float tw=.5+.5*sin(t*(.8+2.6*seed.w)+seed.x*97.);
 glow=smoothstep(0.,.12,f)*(1.-smoothstep(.85,1.,f))*mix(tw,pow(tw,6.),pulse);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 float d=-mv.z;
 glow*=smoothstep(1.,4.,d);
 // Cap near points by angle. Distant ones keep a steady dot and lose light instead.
 float across=min(size*(.6+.8*seed.w)*px/max(d,.01),px*.009);
 glow*=min(1.,across/1.6);
 gl_PointSize=max(across,1.6);
 gl_Position=projectionMatrix*mv;
}`
  const fragment = `
uniform vec3 tint;uniform float day,night,dusk;varying float glow;
void main(){
 float r=length(gl_PointCoord-.5)*2.;
 // A small bright body inside a thin halo.
 float a=1.-smoothstep(0.,1.,r);a=.34*a*a+1.1*(1.-smoothstep(.08,.42,r));
 gl_FragColor=vec4(tint*a*glow*mix(day,night,dusk),1.);
}`
  const layers = []
  cam.layers.enable(1)
  function swarm(n, lo, hi, opts) {
    const seeds = new Float32Array(n * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = rand()
    const g = new T.BufferGeometry()
    g.setAttribute('seed', new T.BufferAttribute(seeds, 4))
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3))
    const mat = new T.ShaderMaterial({
      uniforms: {
        t: { value: 0 },
        dusk: opts.hour ?? twilight,
        px: scale,
        lo: { value: new T.Vector3(...lo) },
        hi: { value: new T.Vector3(...hi) },
        size: { value: opts.size },
        rise: { value: opts.rise },
        sway: { value: opts.sway },
        pulse: { value: opts.pulse || 0 },
        tint: { value: new T.Color(opts.tint) },
        day: { value: opts.day },
        night: { value: opts.night },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    const points = new T.Points(g, mat)
    points.frustumCulled = false
    points.renderOrder = 5
    // Only the visitor's camera sees them. The small reflection targets would
    // enlarge each point, and the ripples would tear it into a flashing patch.
    points.layers.set(1)
    scene.add(points)
    layers.push(mat)
  }
  // Pollen and seed fluff drifting over every street.
  swarm(2600, [-76, 0.3, -15], [52, 7.5, 22], { size: 0.07, rise: 0.05, sway: 0.9, tint: 0xfff1c4, day: 0.9, night: 0.4 })
  // Fireflies low over the gardens, terraces and springs, only at dusk.
  swarm(900, [-76, 0.25, -14], [52, 2.6, 20], { size: 0.09, rise: 0.03, sway: 1.4, pulse: 0.75, tint: 0xc4ff6a, day: 0, night: 2.2 })
  swarm(100, [-62, 5.5, -21], [-41, 12, -9], { size: 0.055, rise: 0.03, sway: 1, pulse: 0.75, tint: 0xe1ff88, day: 0, night: 1.8 })
  // Blue aether rising from the portal and spreading as it climbs.
  swarm(360, [-3.5, 0.4, -9.5], [3.5, 11, -4.5], { size: 0.12, rise: 0.55, sway: 0.5, tint: 0x8fd8ff, day: 1, night: 1.6 })
  // A faint high layer of sparkles that makes the sky feel deep.
  swarm(650, [-95, 11, -45], [75, 34, 45], { size: 0.16, rise: 0.12, sway: 2.5, pulse: 0.5, tint: 0xffe8f4, day: 0.35, night: 1 })

  for (const [x,y,z,dx,dz] of [[88,38,-155,32,38], [135,22,-90,57,28], [-223,30,-151,44,37],
    [-153,18,-76,49,29], [119,.7,139,42,34], [-31,.6,181,57,32], [-190,.1,16,54,35]]) {
    swarm(390,[x,y,z],[x+dx,y+6,z+dz],{size:.095,rise:.055,sway:1.4,pulse:.82,
      tint:z<0?0xcaed69:0x83f9ef,day:.15,night:2.4})
  }
  // Aether lifts off the bay and the square under the eclipse.
  swarm(1100, [-60, -1, 10], [70, 17, 95], { size: 0.115, rise: 0.22, sway: 1.8, pulse: 0.4, tint: 0x66dcff, day: 0, night: 1.5, hour: nightfall })
  swarm(320, [-22, 0.2, -10], [26, 13, 12], { size: 0.08, rise: 0.17, sway: 1.1, pulse: 0.35, tint: 0x9fd4ff, day: 0, night: 1.4, hour: nightfall })
  const m = new T.Object3D(),
    bird = new T.Matrix4(),
    part = new T.Matrix4(),
    hinge = new T.Matrix4(),
    reach = new T.Matrix4()

  // For layout checks: where gull i or swift i is right now.
  const probe = new T.Matrix4()
  animateAir.layers = layers
  animateAir.where = (kind, i) => {
    ;(kind === 'swift' ? swiftMesh : bodies).getMatrixAt(i, probe)
    return [probe.elements[12], probe.elements[13], probe.elements[14]]
  }
  return animateAir
  function animateAir(t) {
    scale.value = (renderer.domElement.height * 0.5) / Math.tan((cam.fov * pi) / 360)
    for (const mat of layers) mat.uniforms.t.value = t

    for (let i = 0; i < count; i++) {
      const g = gulls[i],
        f = g.f
      const a = f.w * t + g.off,
        ra = 1 + g.lane + 0.06 * sin(t * 0.13 + g.seed)
      const x = f.c[0] + f.r[0] * ra * cos(a),
        z = f.c[1] + f.r[1] * ra * sin(a)
      const climb = 0.9 * sin(t * 0.31 + g.seed)
      const y = f.h + g.lift + climb
      // Heading follows the ellipse; turning tighter banks harder.
      const dx = -f.r[0] * sin(a) * f.w,
        dz = f.r[1] * cos(a) * f.w
      const yaw = Math.atan2(dx, dz)
      const bank = -Math.sign(f.w) * (0.22 + 0.12 * sin(t * 0.4 + g.seed))
      // Flap in bursts, then glide with the wings held in a shallow gull's M.
      const flapping = Math.max(0, Math.min(1, (sin(t * 0.37 + g.seed * 3) - (2 * f.glide - 1)) * 2.2))
      const beat = t * g.beat + g.phase
      const a1 = 0.08 + flapping * 0.55 * sin(beat)
      const a2 = -0.16 + flapping * 0.4 * sin(beat - 0.9)
      m.position.set(x, y + flapping * 0.05 * sin(beat + pi), z)
      m.rotation.set(-0.12 * cos(t * 0.31 + g.seed) - 0.04, yaw, bank, 'YXZ')
      m.scale.setScalar(g.size)
      m.updateMatrix()
      bird.copy(m.matrix)
      bodies.setMatrixAt(i, bird)
      tails.setMatrixAt(i, bird)
      heads.setMatrixAt(i, bird)
      beaks.setMatrixAt(i, bird)
      for (const k of [0, 1]) {
        const s = k ? 1 : -1
        hinge.makeRotationZ(s * a1)
        part.multiplyMatrices(bird, hinge)
        inners[k].setMatrixAt(i, part)
        hinge.makeRotationZ(s * a2)
        reach.makeTranslation(s * innerSpan, 0, 0)
        part.multiply(reach).multiply(hinge)
        outers[k].setMatrixAt(i, part)
      }
    }
    for (const mesh of [bodies, tails, heads, beaks, ...inners, ...outers]) mesh.instanceMatrix.needsUpdate = true

    for (let i = 0; i < swifts.length; i++) {
      const s = swifts[i]
      // Two loops at different rates give sudden swerves.
      const a = s.w * t + s.p,
        b = s.q * s.w * t + s.seed
      const x = s.x + s.r * cos(a) + 0.35 * s.r * cos(b),
        z = s.z + s.r * sin(a) + 0.35 * s.r * sin(b)
      const dx = -s.r * sin(a) * s.w - 0.35 * s.r * sin(b) * s.q * s.w,
        dz = s.r * cos(a) * s.w + 0.35 * s.r * cos(b) * s.q * s.w
      m.position.set(x, s.y + 0.8 * sin(t * 0.9 + s.seed), z)
      m.rotation.set(0, Math.atan2(dx, dz), -Math.sign(s.w) * 0.6, 'YXZ')
      const flick = sin(t * 0.8 + s.seed) > 0.4 ? 0.8 + 0.2 * sin(t * 38 + s.seed) : 1
      m.scale.set(flick * 1.2, 1.2, 1.2)
      m.updateMatrix()
      swiftMesh.setMatrixAt(i, m.matrix)
    }
    swiftMesh.instanceMatrix.needsUpdate = true
  }
}
