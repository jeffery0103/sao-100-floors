import { lampGlass, isLamp } from './assets/materials/palette.js'
import {market,priceTag} from './assets/signage.js'
import { addDistricts } from './extension.js'
import { createDetail } from './detail.js'
import { createReflections } from './reflections.js'
import { buildSea } from './sea.js'
import { waveMosaic } from './assets/mosaic.js'
import { cafeX, marketX, groveX } from './plaza.js'
import { gateBase, gateDetails } from './assets/architecture/gate.js'
import { plantSprays } from './assets/vegetation/sprays.js'
import { foliageLight } from './assets/materials/leaves.js'
import { townKit } from './assets/town.js'
import { forest } from './assets/vegetation/forest.js'
import { harbourLine } from './harbour.js'
import * as T from './three.module.min.js'
import { buildCoast } from './scenery.js'
import { buildDistricts, districtClearing, gradeHill, clearRock } from './districts.js'
import { joinSmall } from './cells.js'
import { blow, bunting } from './assets/wind.js'

// Shared geometry factory for the interactive scene and the offline baker.
// It never starts a renderer, attaches controls or downloads a saved layout.
export async function createTown(scene, cam, stage = () => {}, cityLight) {
  const pi = Math.PI, sin = Math.sin, cos = Math.cos, V = T.Vector3
  let seed = 41
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pick = (a) => a[Math.floor(rnd() * a.length)]
  const cream = 0xffefcf,
    white = 0xfff8ec,
    blue = 0x225497,
    iron = 0x243d53,
    gold = 0xd09039,
    stone = 0xd9af82,
    wood = 0x945230,
    roof = 0xc05a32
  const cube = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(1, 12, 9),
    ico = new T.DodecahedronGeometry(1),
    cylinder = new T.CylinderGeometry(1, 1, 1, 16),
    cone = new T.ConeGeometry(1, 1, 16),
    batches = new Map(),
    m = new T.Object3D()
  function obj(g, c, x, y, z, a, b, d, rx = 0, ry = 0, rz = 0) {
    m.position.set(x, y, z)
    m.scale.set(a, b, d)
    m.rotation.set(rx, ry, rz)
    m.updateMatrix()
    if (!batches.has(g)) batches.set(g, [])
    batches.get(g).push([m.matrix.clone(), new T.Color(c),obj.house,isLamp(c)])
  }
  // Offline layout and voxel builds keep the original geometry sinks.
  const twilight = { value: 0 }
  const detail=cityLight ? createDetail(scene, twilight) : null
  obj.detail=detail
  const box = (...a) => obj(cube, ...a),
    ball = (...a) => obj(sphere, ...a),
    leaf = (...a) => obj(ico, ...a),
    cyl = (x, y, z, rad, h, c) => obj(cylinder, c, x, y, z, rad, h, rad)
  function rod(a, b, w, c) {
    let u = new V(...a),
      v = new V(...b),
      q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v.clone().sub(u).normalize()),
      e = new T.Euler().setFromQuaternion(q)
    obj(cylinder, c, ...u.clone().lerp(v, 0.5).toArray(), w, u.distanceTo(v), w, e.x, e.y, e.z)
  }
  function mesh(g, mat, x, y, z) {
    let o = new T.Mesh(g, mat)
    scene.add(o)
    o.position.set(x, y, z)
    return o
  }
  function texture(n, fn) {
    let c = document.createElement('canvas')
    c.width = c.height = n
    fn(c.getContext('2d'), n)
    let t = new T.CanvasTexture(c)
    t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    return t
  }
  function flat(t, x, y, z, w, h, alpha = false) {
    let o = mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t, transparent: alpha }), x, y, z)
    o.rotation.x = -pi / 2
    o.receiveShadow = true
    return o
  }
  // Sky, cumulus and moving water
  // The same noise field is reused for stone, grain, clouds and ripples.
  const noiseField = texture(512, (c, n) => {
    c.fillStyle = 'white'
    c.fillRect(0, 0, n, n)
    for (let k = 4; k <= 512; k *= 2) {
      const l = document.createElement('canvas')
      l.width = l.height = k
      const a = l.getContext('2d'),
        d = a.createImageData(k, k)
      for (let j = 0; j < d.data.length; j += 4) {
        d.data[j] = rnd() * 255
        d.data[j + 1] = rnd() * 255
        d.data[j + 2] = rnd() * 255
        d.data[j + 3] = 255
      }
      a.putImageData(d, 0, 0)
      c.globalAlpha = k === 4 ? 1 : 0.3
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.drawImage(l, i * n, j * n, n, n)
    }
  })
  // The banks of cumulus clouds are painted once onto a cylindrical sky strip.
  // A second noise layer breaks up the edges as the sea breeze moves the strip.
  function summerClouds() {
    const canvas = document.createElement('canvas')
    canvas.width = 4096
    canvas.height = 768
    const c = canvas.getContext('2d')
    let seed = 3781
    const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    function puff(x, y, r, lift) {
      const gradient = c.createRadialGradient(x - r * 0.28, y - r * 0.64, r * 0.14, x, y, r)
      gradient.addColorStop(0, lift ? '#fffdf2' : '#d9e7fa')
      gradient.addColorStop(0.42, lift ? '#fff6e8' : '#bbd2f1')
      gradient.addColorStop(0.89, lift ? '#adbedd' : '#7f9fcf')
      gradient.addColorStop(1, lift ? '#f8fcff08' : '#b6d3f510')
      c.fillStyle = gradient
      c.beginPath()
      c.arc(x, y, r, 0, 2 * pi)
      c.fill()
    }
    for (let i = 0; i < 23; i++) {
      const x = ((i + 0.18 * R()) * 4096) / 23,
        h = 53 + 169 * Math.pow(R(), 1.45),
        y = 610 + R() * 65,
        w = 80 + R() * 98
      for (let k = 0; k < 39; k++) {
        const f = (k / 44) ** 0.8,
          px = x + w * (R() - 0.5) * (1.61 - 0.87 * f) + f * 34,
          py = y - h * f
        const r = (0.48 + R() * 0.55) * Math.min(w * 0.65, h * 0.54)
        for (let dx of [0, -4096, 4096]) {
          if (px + dx < -r * 2 || px + dx > 4096 + 2 * r) continue
          puff(px + dx, py, r, f > 0.72)
          for (let j = 0; j < 8; j++) {
            let a = R() * 2 * pi
            puff(
              px + dx + r * cos(a) * 0.7,
              py + r * sin(a) * 0.68,
              r * (0.1 + 0.25 * R()),
              sin(a) < -0.12 || f > 0.6,
            )
          }
        }
      }
      for (let k = 0; k < 49; k++) {
        let r = 4 + R() * 24
        c.fillStyle = '#d4e5ff21'
        c.beginPath()
        c.ellipse(x + w * (R() - 0.5) * 2, y + r * R(), r * 4, r, 0.02, 0, pi * 2)
        c.fill()
      }
    }
    const strip = new T.CanvasTexture(canvas)
    strip.wrapS = T.RepeatWrapping
    return strip
  }

  noiseField.colorSpace = T.NoColorSpace
  const sky = mesh(
    new T.SphereGeometry(356, 36, 20),
    new T.ShaderMaterial({
      uniforms: { cumulus: { value: summerClouds() }, n: { value: noiseField }, t: { value: 0 } },
      side: T.BackSide,
      depthWrite: false,
      // The sky stays at the far end of the depth range, or the mirrored view
      // of reflections.js would cut off its lower rim.
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
      fragmentShader: `varying vec3 v;uniform sampler2D n,cumulus;uniform float t;
   float noise(vec2 p){return dot(texture2D(n,p).rgb,vec3(1.25,.88,.56))-1.344;}
   float cloud(vec2 p){return noise(p)*.28+noise(p*.244)*.8+noise(p*.060)*1.6;}
   void main(){
   vec3 d=normalize(v);float h=max(.0,d.y);
   vec3 color=mix(vec3(.89,.94,1.),vec3(.19,.58,.952),smoothstep(-.08,.36,h));
   color=mix(color,vec3(.084,.29,.684),smoothstep(.3,.98,h));
   vec2 p=d.xz/(.24+h)*.134+vec2(t*.001,0.);
   float c=cloud(p)+.43-h*.71+sin(p.x*17.+p.y*12.)*.22;
   float f=cloud(p+vec2(.007,-.004));
   vec3 cc=mix(vec3(.72,.83,.98),vec3(1.,.992,.945),smoothstep(-.12,.28,c-f*.74));
   color=mix(color,cc,smoothstep(.18,.39,c)*smoothstep(.21,.44,h)*.52);
   vec2 st=vec2(atan(d.x,d.z)*.1591549+.5+t*.00023,h*1.35+.061);
   vec3 detail=texture2D(n,st*vec2(6.,1.)+vec2(.0,t*.0032)).rgb-.5;
   vec2 rolling=textureLod(n,st*vec2(5.,1.2)+vec2(.0,t*.0018),3.7).rg-.5;
   vec2 billow=rolling*.89+.31*(textureLod(n,st*vec2(11.,2.2)+rolling*.068,3.5).rb-.5);
   vec2 cloudUV=st+billow*vec2(.019,.113);
   vec4 cloudBank=textureLod(cumulus,cloudUV,1.75);
   vec4 litEdge=textureLod(cumulus,cloudUV+vec2(-.002,.017),1.8);
   cloudBank.rgb=mix(cloudBank.rgb*vec3(.95,.982,1.),vec3(1.,.99,.945),smoothstep(.08,.71,cloudBank.a-litEdge.a));
   cloudBank.rgb+=vec3(.12,.105,.087)*(billow.x+billow.y);
   float cover=cloudBank.a*smoothstep(.0,.085,h)*(1.-smoothstep(.5,.71,h));
   color=mix(color,cloudBank.rgb+detail.b*.036,cover);
   c=mix(c,cloudBank.g*.75,cover);

   color=mix(color,vec3(.76,.80,.84),.24+.16*(1.-h));
   float sun=clamp(dot(d,normalize(daySun)),0.,1.);
   color+=vec3(.88,.66,.38)*(pow(sun,37.)*.43+pow(sun,900.));
   gl_FragColor=vec4(color,1.);}`,
    }),
    0,
    0,
    0,
  )
  sky.renderOrder = -5
  const seaTime = { value: 0 }
  const reflections = createReflections({ scene, cam, twilight })
  const { prior, mirrorCam, wetVP, wetRT, reflectedDetails, reflect } = reflections
  const water = buildSea({ mesh, texture, noiseField, clock: seaTime, reflections })
  // Stone paving. Slightly different corners and bevels for each limestone block.
  // Use a separate stream for wear so it never moves a building, tree or cat.
  let weatherSeed = 7331
  const wear = () => (weatherSeed = (weatherSeed * 48271) % 2147483647) / 2147483647
  const paving = texture(1536, (c, n) => {
    c.fillStyle = '#87796b'
    c.fillRect(0, 0, n, n)
    for (let j = 0; j < 24; j++)
      for (let i = -1; i < 16; i++) {
        let x = i * 96 + 48 * (j % 2),
          y = j * 64,
          g = c.createLinearGradient(x, y, x + 11, y + 62)
        g.addColorStop(0, '#fff6dc')
        g.addColorStop(0.08, pick(['#e2c9a9', '#fff1da', '#ebddc1', '#dbcbc0', '#dac0ab', '#fff7e2']))
        g.addColorStop(0.94, pick(['#ddc4a4', '#cfae93', '#f7e0c4', '#cbb5a9', '#ecd3b8']))
        g.addColorStop(1, '#ad9381')
        c.fillStyle = g
        c.beginPath()
        const corner = 1 + rnd() * 4
        // Broken arrises catch a thin strip of sun. Vary each slab individually.
        c.moveTo(x + corner + 1, y + 1)
        c.lineTo(x + 93 - wear() * 4, y + 1 + wear())
        c.lineTo(x + 95, y + corner)
        c.lineTo(x + 95 - wear() * 1.7, y + 60)
        c.lineTo(x + 91, y + 63)
        c.lineTo(x + 2 + wear() * 6, y + 63 - wear())
        c.lineTo(x + 1, y + 59)
        c.lineTo(x + 1 + wear(), y + corner)
        c.closePath()
        c.fill()
        c.save()
        c.clip()
        for (let k = 0; k < 16; k++) {
          const px = x + wear() * 96,
            py = y + wear() * 64,
            w = 1 + wear() ** 3 * 27
          c.fillStyle = k % 3 === 0 ? '#91593718' : '#fffaeb22'
          c.beginPath()
          c.ellipse(px, py, w, w * (0.1 + wear() * 0.45), wear() - 0.5, 0, pi * 2)
          c.fill()
        }
        if (wear() < 0.21) {
          let px = x + wear() * 92,
            py = y
          c.beginPath()
          c.moveTo(px, py)
          for (let k = 0; k < 9; k++) c.lineTo((px += wear() * 7 - 3), (py += wear() * 4))
          c.strokeStyle = '#7c594d69'
          c.lineWidth = 0.86
          c.stroke()
        }
        c.restore()
      }
    for (let i = 0; i < 78000; i++) {
      c.fillStyle = i % 2 ? '#957d6126' : '#ffffff54'
      c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1.5)
    }
  })
  paving.repeat.set(10, 4)
  const ground = flat(paving, 0, 0, -6, 80, 32)
  const stoneMap = new T.TextureLoader().load('./assets/limestone.webp')
  stoneMap.colorSpace = T.SRGBColorSpace
  stoneMap.wrapS = stoneMap.wrapT = T.MirroredRepeatWrapping
  stoneMap.repeat.set(25, 10)
  stoneMap.anisotropy = 4
  ground.material = new T.MeshStandardMaterial({map:stoneMap, roughness:.88})
  box(stone, 0, -1.51, -6, 80, 3, 32)
  const waves = waveMosaic(texture,pick)
  let disk = mesh(new T.CircleGeometry(6.55, 96), new T.MeshStandardMaterial({ map: waves, roughness:.52 }), 0, 0.016, 0.4)
  disk.rotation.x = -pi / 2
  disk.receiveShadow = true
  for (let i = -40; i < 40; i++) {
    if ((i < -2 || i >= 2) && (i < 28 || i > 35)) box(cream, i + 0.5, 0.08, 9.8, 0.99, 0.2, 0.4)
    box(blue, i + 0.5, 0.01, 8.9, 0.98, 0.025, 0.19)
    box(blue, i + 0.5, 0.01, 8.5, 0.98, 0.025, 0.06)
  }
  // Break the rope at the lamps, citrus pots and planters. Each span has two anchors.
  const quayBeds = [-28, -16, -8, 8, 16]
  const quayLamps = [-21, -13, -6, 3, 12, 21]
  for (let x = -38; x < 40; x += 4) {
    if (x === 30 || x === 34) continue
    if (!quayLamps.includes(x)) {
      cyl(x, 0.4, 9.74, 0.1, 0.8, iron)
      ball(gold, x, 0.86, 9.74, 0.14, 0.14, 0.14)
    }
    if (x !== -2 && x !== 26 && x < 38 && !quayBeds.includes(x + 2) &&
        !quayLamps.some(u => u >= x && u <= x + 4) && ![-6, 2, 18].includes(x))
      for (let i = 0; i < 6; i++)
        rod(
          [x + (i * 2) / 3, 0.67 - 0.24 * sin((i * pi) / 6), 9.74],
          [x + ((i + 1) * 2) / 3, 0.67 - 0.24 * sin(((i + 1) * pi) / 6), 9.74],
          0.022,
          iron,
        )
  }
  // Reusable cutout bouquets: lit foliage, blossoms and sun-facing tips
  const garden = new Map()
  function cluster(c, x, y, z, w, h, ry = 0, rz = 0, rx = 0) {
    if (!garden.has(c)) garden.set(c, [])
    if (z < -9.55 && x > cafeX(-22.85) && x < cafeX(-7.8) && y - h / 2 < 4.21 && z + w / 2 > -9.72) z = -9.73 - w / 2
    if (z < -9.17 && x > marketX(8.2) && x < marketX(26.1) && y - h / 2 < 4.21 && z + w / 2 > -9.51) z = -9.51 - w / 2
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    m.scale.set(w, h, 1)
    m.updateMatrix()
    garden.get(c).push(m.matrix.clone())
  }
  function foliage() {
    const {bouquet,canopy,sprayGeometry} = plantSprays(T,texture,rnd)
    const plume = sprayGeometry()
    for (let [kind, matrices] of garden) {
      const ornamental = ['grove', 'rose'].includes(kind)
      const mat = new T.MeshLambertMaterial({
        map: ornamental ? canopy(kind) : bouquet(kind),
        alphaTest: 0.31,
        side: T.DoubleSide,
        emissive: ornamental ? 0x231724 : 0x251814,
      })
      // A curved canopy scatters light evenly when viewed from the reverse side.
      mat.onBeforeCompile = (sh) => {
        foliageLight(sh,false)
        sh.uniforms.season = twilight
        blow(sh)
        sh.vertexShader =
          sh.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
      {
        vec3 home=instanceMatrix[3].xyz;
        float own=home.x*2.3+home.z*3.1+home.y, lift=.63+position.y;
        float push=(.05*gustAt(home.xz)+.03*sin(windClock*1.7+own+position.x*3.))*lift*lift;
        transformed+=windIn(instanceMatrix,vec3(windWay.x,.25*sin(windClock*2.9+own+position.x*6.),windWay.y)*push);
      }
     `,
          )
        sh.fragmentShader =
          'uniform float season;\n' +
          sh.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*mix(vec3(.8,.86,.8),vec3(.54,.32,.52),season),mix(.14,.51,season));
      float greenLeaf=step(diffuseColor.r,diffuseColor.g);
      outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.213,.715,.072))),
        (.08+.14*greenLeaf)*(1.-season));
      #include <opaque_fragment>`,
          )
      }
      let cells = new Map()
      for (const mt of matrices) {
        const e = mt.elements
        const w = Math.min(6, Math.hypot(e[0], e[1], e[2])) * 0.87
        for (let j = 8; j < 11; j++) e[j] *= w
        const key = Math.floor((e[12] + 22) / 46) + Math.floor((e[14] + 22) / 46) * 16
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(mt)
      }
      for (const arr of joinSmall(cells.values(), plume.index.count / 3)) {
        let cl = new T.InstancedMesh(plume, mat, arr.length)
        arr.forEach((tr, i) => cl.setMatrixAt(i, tr))
        cl.castShadow = true
        cl.receiveShadow = true
        cl.computeBoundingSphere()
        cl.matrixAutoUpdate = false
        scene.add(cl)
      }
    }
  }

  const ringCache = new Map()
  const town = townKit({T, box, cyl, ball, rod, obj, cone, leaf, rim, cluster, texture, mesh, rnd})
  const {windowAt, flowers, pot, swags, plaque, wallLamp, gardenWall, produce, bottle, pastry, mug} = town
  // Offset the café at the geometry sinks so instancing, signs, lights and
  // baked shadows share a transform without changing the gallery model.
  const pointWest = ([x, y, z]) => [cafeX(x), y, z]
  const cafe = townKit({
    T, sphere, cone, texture, rnd,
    box: (c, x, ...args) => box(c, cafeX(x), ...args),
    ball: (c, x, ...args) => ball(c, cafeX(x), ...args),
    leaf: (c, x, ...args) => leaf(c, cafeX(x), ...args),
    cluster: (c, x, ...args) => cluster(c, cafeX(x), ...args),
    obj: (g, c, x, ...args) => obj(g, c, cafeX(x), ...args),
    mesh: (g, mat, x, ...args) => mesh(g, mat, cafeX(x), ...args),
    cyl: (x, ...args) => cyl(cafeX(x), ...args),
    rim: (x, ...args) => rim(cafeX(x), ...args),
    rod: (a, b, ...args) => rod(pointWest(a), pointWest(b), ...args),
  })
  await stage('renderer and textures')
  const trees = forest(scene, twilight)
  function tree(x,y,z,s) {
    trees.plant('lemon',x,y,z,s)
    // Preserve the layout seed consumed by the former seven boughs and eleven fruits.
    for (let i=0; i<7*8+11; i++) rnd()
  }
  gateBase({T,box,mesh,cream,stone,gold,pot,clock:seaTime,plantSide:s=>tree(s*groveX,0,-6.64,1.25)})
  // Café
  cafe.cafeShell()
  for (const x of [-19, -13]) cafe.terrace(x)
  for (let x of [-22, -8.3].map(cafeX)) {
    pot(x, 2.32)
    tree(x, 0, 4.6, 1.06)
  }
  tree(marketX(26.65), 0, 2.2, 1.06)
  // Open a through aisle on both sides of the bottle displays.
  const hallCenter = marketX(17)
  const hallPosts = [9, 13, 17, 21, 25].map(marketX)
  const hallBays = [11, 15, 19, 23].map(marketX)
  const hallRows = [-1.14, -4.77]
  const stallRows = [1.85, -6.04]
  // Glazed market
  const glass = new T.MeshPhongMaterial({
    color: 0x81cdd9,
    transparent: true,
    opacity: 0.28,
    side: T.DoubleSide,
    depthWrite: false,
    shininess: 70,
  })
  let vault = mesh(new T.CylinderGeometry(4.5, 4.5, 16, 36, 1, true, 0, pi), glass, hallCenter, 3.54, -3)
  vault.rotation.set(0, 0, pi / 2)
  for (let x = marketX(9); x <= marketX(25); x += 2) {
    if (hallPosts.includes(x)) for (let s of [-1, 1]) {
      box(iron, x, 1.8, -3 + s * 4.5, 0.16, 3.6, 0.16)
      cyl(x, 0.27, -3 + s * 4.5, 0.18, 0.54, gold)
    }
    for (let j = 0; j < 18; j++) {
      let a = (j * pi) / 18,
        b = ((j + 1) * pi) / 18
      rod([x, 3.54 + 4.5 * sin(a), -3 + 4.5 * cos(a)], [x, 3.54 + 4.5 * sin(b), -3 + 4.5 * cos(b)], 0.087, iron)
    }
  }
  for (let i = 0; i <= 12; i++) {
    let a = (pi * i) / 12
    box(iron, hallCenter, 3.54 + 4.51 * sin(a), -3 + 4.51 * cos(a), 16.22, 0.09, 0.09)
  }
  cyl(hallCenter, 8, -3, 1.74, 0.5, iron)
  ball(0x648da2, hallCenter, 8.28, -3, 1.68, 1.16, 1.68)
  cyl(hallCenter, 9.5, -3, 0.09, 1, gold)
  for (let j = 0; j < 4; j++) {
    let x = hallBays[j]
    for (let z of stallRows) {
      box(wood, x, 0.58, z, 3.58, 1.16, 1.32)
      for (let i = 0; i < 4; i++) {
        box(0xc4884a, x, 0.22 + i * 0.27, z + 0.66, 3.58, 0.21, 0.05)
        produce(j, i, x - 1.33 + i * 0.9, z)
      }
    }
    ball(lampGlass(0xffca67), x, 4.29, -3, 0.36, 0.46, 0.36)
    cyl(x, 6.12, -3, 0.04, 3.58, iron)
  }
  for (let j = 0; j < 4; j++) {
    windowAt(hallBays[j], 2.4, -8.85, 1.6)
    flowers(hallBays[j], 1.31, -8.4, 1)
  }
  for (let j = 0; j < 3; j++) {
    let x = cafeX(-19.1) + 4.1 * j
    box(0x593429, x, 2.13, -9.41, 3.58, 2.98, 0.18)
    for (let y of [1.54, 2.22, 2.9]) {
      box(wood, x, y, -9.23, 3.62, 0.11, 0.32)
    }
  }
  for (let i = 0; i < 14; i++) {
    let x = cafeX(-21.35) + i * 0.97
    box(wood, x, 7.58, -2.75, 0.13, 0.21, 0.95)
  }
  for (let x of [-22, -17, -11, -8].map(cafeX)) {
    flowers(x, 5.78, -2.78, 0.62)
    pot(x, -2)
  }
  for (let x of [cafeX(-24.5), 36]) tree(x, 0, 7.9, 1.3)
  for (let x of quayLamps) {
    if(detail){detail.post(x,0,9.64);continue}
    cyl(x, 1.68, 9.64, 0.07, 3.36, iron)
    cyl(x, 0.3, 9.64, 0.2, 0.6, iron)
    cyl(x, 3.36, 9.64, 0.19, 0.5, lampGlass(0xffdc8e))
    obj(cone, iron, x, 3.77, 9.64, 0.31, 0.39, 0.31)
  }
  // Local architectural details
  const cut = new T.PlaneGeometry(1, 1),
    brass = 0xf4b958
  function rim(x, y, z, r, w, col, rx = 0, ry = 0) {
    const ratio = Math.max(0.01, Math.round((w / r) * 100) / 100)
    if (!ringCache.has(ratio)) ringCache.set(ratio, new T.TorusGeometry(1, ratio, 5, 24))
    obj(ringCache.get(ratio), col, x, y, z, r, r, r, rx, ry)
  }
  // The arch, metalwork and lights share a small set of near-field geometries.
  gateDetails({T, scene, ball, cyl, cityLight, twilight, clock: seaTime})
  for (let s of [-1, 1]) {
    let x = s * 2.46
    for (let j = 0; j < 4; j++) flowers(s * (groveX - 0.73 + 0.42 * j), 0.48, -6.63, 0.53)
    for (let j = 4; j < 9; j++) {
      let xx = s * (groveX + (j - 6) * 0.4)
      box(stone, xx, 0.25, -6.48, 0.38, 0.49, 0.69)
      box(cream, xx, 0.54, -6.48, 0.4, 0.1, 0.72)
    }
  }
  for (let i = 0; i < 4; i++) box(0xc7893c, 0, 0.135 + i * 0.17, -5.49 - i * 0.33, 7.92 - i * 0.55, 0.025, 0.04)
  const petals = new T.InstancedMesh(
    new T.TetrahedronGeometry(0.95),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    115,
  )
  petals.frustumCulled = false
  const drift = Array.from({ length: 115 }, (_, i) => {
    petals.setColorAt(i, new T.Color(pick([0xff97b4, 0xe42d7b, 0xffc8b6, 0xff6b8f])))
    return [
      i < 65 ? cafeX(-21) + rnd() * 13 : marketX(8) + 17 * rnd(),
      i < 65 ? -2.45 : 2.68,
      rnd() * 60,
      0.25 + rnd() * 0.26,
      0.017 + rnd() * 0.036,
    ]
  })
  scene.add(petals)
  function seaBreeze(t) {
    for (let i = 0; i < drift.length; i++) {
      let [x, z, p, v, w] = drift[i],
        a = t + p,
        y = (a * v) % 4.4
      m.position.set(x + 0.33 * sin(a * 1.82) + 0.57 * y, 4.61 - y, z + 0.47 * cos(a * 1.48) + 0.73 * y)
      m.scale.set(w, w * 0.23, w * 0.68)
      m.rotation.set(a * 1.3, p, a * 0.79)
      m.updateMatrix()
      petals.setMatrixAt(i, m.matrix)
    }
    petals.instanceMatrix.needsUpdate = true
  }
  const motes = new T.BufferGeometry(),
    spark = []
  for (let i = 0; i < 140; i++) spark.push((rnd() - 0.5) * 4, rnd() * 4.75, -7.5 + rnd() * 1.28)
  motes.setAttribute('position', new T.Float32BufferAttribute(spark, 3))
  const dust = new T.Points(
    motes,
    new T.PointsMaterial({
      color: 0xe3ffff,
      size: 0.105,
      depthWrite: false,
      alphaMap: texture(64, (ctx, n) => {
        const glow = ctx.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2)
        glow.addColorStop(0,'white')
        glow.addColorStop(.21,'#eee')
        glow.addColorStop(.43,'#555')
        glow.addColorStop(1,'black')
        ctx.fillStyle = glow
        ctx.fillRect(0,0,n,n)
      }),
      transparent: true,
      opacity: 0.85,
      blending: T.AdditiveBlending,
    }),
  )
  scene.add(dust)
  // Upper windows, tiled eaves, balcony rails and dangling vines
  cafe.cafeDetails()
  cafe.catSign()
  cafe.menu()
  cafe.swags([-21, 6.6, -2.18], [-8.7, 6.45, -2.18], 1.77, 32, true)
  swags([cafeX(-8.7), 6.45, -2.18], [-4.62, 4.3, -6.6], 0.56, 12, true)
  // Produce awnings, joinery and ironwork
  for (let j = 0; j <= 8; j++) {
    let x = marketX(9) + 2 * j
    if (j % 2 === 0) for (let z of [1.5, -7.5]) {
      for (let y of [0.16, 0.35, 0.68, 2.85, 3.22, 3.48]) cyl(x, y, z, y < 0.4 ? 0.19 : 0.15, 0.095, gold)
      for (let s of [-1, 1]) rod([x, 2.55, z], [x + s * 0.86, 3.48, z], 0.048, iron)
    }
    for (let i = 0; i <= 12; i++) {
      let a = (i * pi) / 12
      ball(brass, x, 3.54 + 4.54 * sin(a), -3 + 4.54 * cos(a), 0.094, 0.094, 0.094)
    }
    if (j % 2 === 0) {
      rod([x, 2.07, 1.5], [x, 2.78, 3.27], 0.047, iron)
      cyl(x, 1.35, 3.26, 0.045, 2.72, iron)
      cyl(x, 0.22, 3.26, 0.126, 0.44, iron)
      wallLamp(x, 2.32, 3.19)
      cluster('pink', x, 3.51, 1.96, 1.29, 1.4, 0, 0)
    }
    if (j < 8) {
      let u = x + 1
      rim(u, 3.98, 1.52, 0.34, 0.033, brass)
      for (let s of [-1, 1]) {
        rod([u + s * 0.23, 3.78, 1.53], [u + s, 4.34, 1.53], 0.024, brass)
        rim(u + s * 0.67, 3.82, 1.56, 0.138, 0.02, iron)
      }
    }
  }
  for (let x of [marketX(9), marketX(25)]) {
    for (let i = 1; i < 12; i++)
      rod([x, 3.54, -3], [x, 3.54 + 4.46 * sin((i * pi) / 12), -3 + 4.46 * cos((i * pi) / 12)], 0.038, iron)
    rim(x, 3.54, -3, 1.04, 0.098, brass, 0, pi / 2)
    box(iron, x, 3.54, -3, 0.18, 0.21, 9.5)
  }
  for (let j = 0; j < 4; j++) {
    let x = hallBays[j]
    plaque(x,2.119,3.31,1.38,.48,c=>market(c,j))
    for (let s of [-1, 1]) cyl(x + 0.58 * s, 2.409, 3.29, 0.012, 0.34, gold)
    for (let z of stallRows) {
      for (let k = 0; k < 5; k++) {
        let u = x - 1.78 + k * 0.889
        box(0x713818, u, 0.84, z + 0.728, 0.084, 1.14, 0.09)
        box(0xbd8049, u, 1.29, z, 0.058, 0.249, 1.42)
        for (let y of [0.42, 0.91, 1.27]) ball(iron, u, y, z + 0.787, 0.022, 0.022, 0.022)
      }
      for (let y of [0.18, 1.17, 1.31]) box(0xe2ab66, x, y, z + 0.704, 3.67, 0.093, 0.082)
      for (let k = 0; k < 4; k++) {
        let u = x - 1.33 + k * 0.89
        box(cream, u, 1.054, z + 0.798, 0.456, 0.225, 0.028)
        if (j === 2) flowers(u, 1.289, z, 0.72)
      }
    }
    swags([x - 2, 4.86, 1.62], [x + 2, 4.86, 1.62], 0.68, 12, true)
  }
  for (let i = 0; i < 24; i++) {
    let a = (i * pi) / 12
    rod([hallCenter + 1.67 * cos(a), 8.2, -3 + 1.67 * sin(a)], [hallCenter + 1.18 * cos(a), 9.13, -3 + 1.18 * sin(a)], 0.046, gold)
  }
  rim(hallCenter, 8.24, -3, 1.76, 0.086, gold, pi / 2)
  for (let i = 0; i < 5; i++) cyl(hallCenter, 9.42 + i * 0.105, -3, 0.61 - 0.092 * i, 0.115, iron)
  ball(brass, hallCenter, 10.11, -3, 0.19, 0.19, 0.19)
  for (let x of quayLamps) {
    for (let j = 0; j < 4; j++)
      cyl(x + 0.176 * sin((j * pi) / 2), 3.365, 9.64 + 0.176 * cos((j * pi) / 2), 0.019, 0.544, iron)
    for (let h of [0.28, 0.61, 2.75, 3.08, 3.61, 3.94])
      cyl(x, h, 9.64, h === 3.08 || h === 3.61 ? 0.235 : 0.115, 0.075, brass)
    box(iron, x, 2.89, 9.64, 1.1, 0.06, 0.072)
    box(blue, x + 0.34, 2.24, 9.64, 0.446, 1.19, 0.049)
    box(brass, x + 0.34, 2.31, 9.6, 0.27, 0.27, 0.052, 0, 0, 0.785)
    box(brass, x + 0.34, 1.78, 9.59, 0.44, 0.04, 0.035)
  }
  for (const x of [-23,-7,6,24]) town.bench(x)
  // The bay continues past the playable promenade.
  const twig = new T.TetrahedronGeometry(0.95)
  // The stone corner inlays sit flush with the paving. Keep both 4 m
  // meeting areas free of props and south of the lemon trees.
  for (const side of [-1, 1]) {
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      const x = side * groveX + dx * 2, z = -2.7 + dz * 2
      box(blue, x - dx * 0.49, 0.012, z, 0.78, 0.021, 0.08)
      box(blue, x, 0.012, z - dz * 0.49, 0.08, 0.021, 0.78)
      box(blue, x, 0.013, z, 0.28, 0.024, 0.28, 0, pi / 4)
      box(gold, x, 0.026, z, 0.15, 0.01, 0.15, 0, pi / 4)
    }
  }
  // Two blue tile trails lead around the portal to the hill stairs.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const x = s * (5.57 - Math.max(0, j - 7) * 0.48)
      box(blue, x, 0.032, -4.72 - j * 0.75, 0.26, 0.018, 0.26, 0, pi / 4)
    }
  }
  // Harbour banners, lantern chains and bougainvillea frame each approach.
  function fiesta(a, b, dip, count) {
    swags(a, b, dip, count, false)
    for (let i = 0; i < count; i++) {
      let f = (i + 0.5) / count,
        [x, y, z] = a.map((v, k) => v + (b[k] - v) * f)
      y -= 4 * dip * f * (1 - f)
      if (i % 3 === 1) {
        cyl(x, y - 0.14, z, 0.019, 0.28, iron)
        cyl(x, y - 0.28, z, 0.092, 0.09, brass)
        ball(lampGlass(0xffde91), x, y - 0.48, z, 0.152, 0.195, 0.152)
        cyl(x, y - 0.66, z, 0.051, 0.07, gold)
      } else
        obj(
          bunting,
          [0x287d99, cream, 0xdd643b, 0xe9ae32, 0x23578b, cream][i % 6],
          x,
          y,
          z,
          0.43,
          0.54,
          0.54,
          0,
          -Math.atan2(b[2] - a[2], b[0] - a[0]),
          0.09 * sin(i),
        )
    }
  }
  // Part the bunting at the piers, so nothing crosses the crown of the gate.
  fiesta([cafeX(-8.8), 7.78, -2.51], [-4.62, 4.62, -6.6], 0.9, 26)
  fiesta([4.62, 4.62, -6.6], [marketX(9), 8.19, -2.96], 0.9, 26)
  fiesta([marketX(9), 6.78, 0.08], [marketX(24.7), 6.36, 5.4], 1.22, 26)
  fiesta([cafeX(-22.56), 6.31, 4.6], [cafeX(-7.74), 6.11, 4.6], 1.37, 24)
  for (let x of [cafeX(-22.56), cafeX(-7.74), marketX(24.7)]) {
    let z = x > 0 ? 5.4 : 4.6
    cyl(x, 3.2, z, 0.068, 6.4, iron)
    ball(gold, x, 6.42, z, 0.138, 0.18, 0.138)
    for (let k = 0; k < 7; k++) cluster('pink', x + 0.4 * sin(k), k * 0.32 + 4.2, z + 0.4, 1.77, 1.32, k, 0)
  }
  for (let s of [-1, 1]) {
    let x = s * (groveX - 1.11)
    for (let j = 0; j < 4; j++) {
      let u = x + s * (0.36 - j * 0.41)
      let h = 4.27 + j * 0.48
      rod([x, 1.2, -7.1], [u, h, -6.54], 0.062, wood)
      for (let k = 0; k < 4; k++)
        cluster('pink', u + 0.31 * k - 0.45, h, -6.54 + 0.15 * k, 2.12, 1.88, k * 0.77, rnd())
    }
  }
  for (let i = 0; i < 18; i++)
    cluster('pink', cafeX(-21.21) + i * 0.716, 7.51 + sin(i) * 0.09, -2.74, 1.49, 1.13, 0.13, rnd() - 0.5)
  for (let j = 0; j < 5; j++) {
    let x = hallPosts[j]
    for (let i = 0; i < 6; i++)
      cluster('pink', x + 0.27 * sin(i), 3.58 - 0.212 * i, 2.15, 0.8, 0.81, 0.36 * cos(i), 0.12)
  }
  for (let i = 0; i < 7; i++) {
    let x = marketX(10.97) + 2 * i,
      z = 1.55
    for (let k = 0; k < 2; k++) {
      let u = x + k * 1.06
      rod([u, 3.4, z], [u + 0.5, 4.41, z], 0.024, gold)
    }
  }
  for (let i = 0; i < 8; i++) {
    let x = marketX(9) + 2 * i
    // horizontal bands accent the market roof
    for (let k = 0; k < 9; k++) {
      let a = ((2 * k + 1) * pi) / 18
      box(0x387184, x + 1, 3.54 + 4.54 * sin(a), -3 + 4.54 * cos(a), 2.05, 0.046, 0.046)
    }
  }
  // Painted produce cards share one texture and one draw call on both counters.
  const cardAtlas = texture(1024, (c) => {
    const cards = [
      ['Limone', '4'],
      ['Arancia', '6'],
      ['Lime', '4'],
      ['Cedro', '7'],
      ['Pomodoro', '6'],
      ['Peperone', '5'],
      ['Oliva', '8'],
      ['Ciliegia', '7'],
      ['Rosa', '9'],
      ['Verbena', '8'],
      ['Viola', '9'],
      ['Menta', '4'],
      ['Brioche', '8'],
      ['Pane', '5'],
      ['Torta', '9'],
      ['Focaccia', '6'],
    ]
    c.textAlign = 'center'
    cards.forEach(([item, price], i) => {
      c.save()
      c.translate(256 * (i % 4), 256 * Math.floor(i / 4))
      priceTag(c,item,price,i)
      c.restore()
    })
  })
  const cards = [],
    cardUV = []
  function priceCard(x, y, z, id) {
    const u = (id % 4) * 0.25,
      v = 1 - Math.floor(id / 4) * 0.25
    for (let [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      cards.push(x + (i - 0.5) * 0.464, y + (j - 0.5) * 0.238, z)
      cardUV.push(u + 0.002 + i * 0.246, v - 0.248 + j * 0.246)
    }
  }
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) for (let z of [2.675, -5.075]) priceCard(marketX(9.67) + j * 4 + i * 0.89, 1.054, z, j * 4 + i)
  const labels = new T.BufferGeometry()
  labels.setAttribute('position', new T.Float32BufferAttribute(cards, 3))
  labels.setAttribute('uv', new T.Float32BufferAttribute(cardUV, 2))
  mesh(labels, new T.MeshLambertMaterial({ map: cardAtlas }), 0, 0, 0)
  // The rear shutters are recessed into a continuous wall, under the glass ribs.
  box(0xffedd0, hallCenter, 1.957, -9.24, 16.43, 3.92, 0.54)
  box(cream, hallCenter, 3.98, -9.24, 16.71, 0.219, 0.817)
  box(roof, hallCenter, 4.141, -9.21, 16.81, 0.177, 0.911)
  for (let x of hallPosts) {
    box(stone, x, 1.931, -8.896, 0.272, 3.85, 0.227)
    box(gold, x, 3.754, -8.895, 0.419, 0.114, 0.357)
  }
  for (let j = 0; j < 4; j++) {
    const x = hallBays[j]
    // Hang the two brass galleries from the roof ribs instead of planting posts in the aisles.
    for (let z of hallRows) {
      box(iron, x, 4.18, z, 4.01, 0.119, 0.139)
      const ceiling = 3.54 + Math.sqrt(4.5 ** 2 - (z + 3) ** 2)
      rod([x, 4.19, z], [x, ceiling, z], 0.033, iron)
      for (let s of [-1, 1]) rod([x, 5.05, z], [x + s * 0.86, 4.18, z], 0.028, gold)
    }
  }
  for (let x of [-19.1, -15, -10.9].map(cafeX)) {
    box(0xf9d186, x, 1.731, -7.631, 3.392, 0.012, 0.026)
    for (let k = 0; k < 6; k++) {
      const u = x - 1.46 + 0.58 * k
      box(0xf2dfab, u, 1.127, -7.364, 0.312, 0.137, 0.029)
      box(0x9d744b, u, 1.132, -7.344, 0.199, 0.023, 0.009)
    }
  }

  // Foreground seams, mooring rings and ropes
  for (let x = -36; x < 36; x += 4) {
    if (x !== 28 && x !== 32) rim(x + 2, 0.53, 9.619, 0.097, 0.021, brass)
    for (let z of [9.35, 9.52]) box(0x806043, x + 2, 0.028, z, 3.987, 0.015, 0.034)
    for (let j = 0; j < 7; j++) box(0xfff0c8, x + j * 0.56, 0.005, 9.24, 0.546, 0.025, 0.16)
  }
  for (let j = 0; j < 8; j++) {
    let x = -42 + j * 13,
      z = 22 + sin(j * 2.8) * 3
    cyl(x, -0.68, z, 0.211, 0.78, 0xd63f2a)
    cyl(x, -0.612, z, 0.217, 0.14, white)
    ball(0xdd4626, x, -0.29, z, 0.208, 0.189, 0.208)
    rim(x, -1.064, z, 0.47, 0.028, white, pi / 2)
  }
  for (let x of [-34]) {
    gardenWall(x, 8, 10, 1)
    for (let j = 0; j < 6; j++) cluster('pink', x + 1.6 * j - 4, 1.3, 8, 1.92, 1.46, 0.3, 0.12)
  }
  // Shop fittings, enamel ware, hand-painted bottles and the café's working counter.
  cafe.coffeeMenu()
  cafe.cafeInterior()
  // Covered hall: spice jars, citrus, a florist, and a baker. The centre line stays open.
  for (let j = 0; j < 4; j++) {
    let x = hallBays[j]
    for (let side of [1, -1]) {
      const z = hallRows[side === 1 ? 0 : 1]
      box(wood, x, 0.065, z, 2.59, 0.13, 0.855)
      box(0x613111, x, 0.562, z, 2.567, 0.94, 0.83)
      box(stone, x, 1.068, z, 2.73, 0.086, 0.94)
      for (let s of [-1, 1]) cyl(x + s * 1.272, 0.55, z - side * 0.426, 0.05, 0.93, wood)
      for (let k = 0; k < 11; k++)
        box(k % 3 ? wood : 0xab6031, x - 1.18 + k * 0.236, 0.562, z - side * 0.427, 0.224, 0.887, 0.042)
      for (let y of [0.13, 0.94]) box(brass, x, y, z - side * 0.452, 2.63, 0.048, 0.048)
      for (let k = 0; k < 3; k++) {
        let a = x - 0.86 + 0.86 * k
        if (side === 1) {
          for (let m = 0; m < 6; m++)
            bottle(
              a - 0.246 + (m % 3) * 0.246,
              1.111,
              z + 0.15 - Math.floor(m / 3) * 0.31,
              (j+k)%4,
              0.8 + rnd() * 0.53,
            )
        } else if (j === 2) {
          cyl(a, 1.281, z, 0.218, 0.385, 0x327b84)
          cyl(a, 1.464, z, 0.232, 0.048, gold)
          flowers(a, 1.527, z, 0.528)
        } else if (j === 3) {
          pastry(a, 1.114, z - 0.13, k)
          mug(a, 1.114, z + 0.214, k)
        } else {
          box(0xcb884a, a, 1.171, z, 0.803, 0.134, 0.703)
          for (let h=0;h<12;h++)
            town.fruit([0,2,4][(j+k)%3], a-.269+(h%4)*.18,1.238,z-.192+Math.floor(h/4)*.19,h*2.4,.087)
        }
      }
    }
    for (let y of [3.984, 4.566]) cyl(x, y, -3, 0.296, 0.088, iron)
    for (let k = 0; k < 6; k++)
      cyl(x + 0.326 * cos((k * pi) / 3), 4.27, -3 + 0.326 * sin((k * pi) / 3), 0.021, 0.622, iron)
    for (let z of hallRows) swags([x - 2, 4.18, z], [x + 2, 4.18, z], 0.72, 10, true)
  }
  for (let side of [-1, 1]) {
    box(blue, marketX(16.9), 0.016, -3 + side * 0.723, 16.4, 0.025, 0.096)
    box(gold, marketX(16.9), 0.018, -3 + side * 0.607, 16.4, 0.025, 0.045)
  }
  for (let x = marketX(9); x <= marketX(25); x += 2) {
    box(blue, x, 0.013, -3, 0.454, 0.026, 0.454, 0, pi / 4)
    box(cream, x, 0.031, -3, 0.282, 0.016, 0.282, 0, pi / 4)
    box(brass, x, 0.044, -3, 0.144, 0.015, 0.144, 0, pi / 4)
  }
  // Opposite end of the market. Blue shutters and a port clock below the glass fan.
  const dial = texture(512, (c) => {
    c.fillStyle = '#ffe7b5'
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    for (let i = 0; i < 60; i++) {
      c.rotate(pi / 30)
      c.fillStyle = '#3b423f'
      c.fillRect(-2, -232, 4, i % 5 === 4 ? 24 : 10)
    }
    c.font = 'bold 52px Georgia'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let j = 1; j <= 12; j++) c.fillText(j + '', 183 * sin((j * pi) / 6), -183 * cos((j * pi) / 6))
    c.lineCap = 'round'
    c.strokeStyle = '#263e49'
    c.lineWidth = 15
    for (let [x, y] of [
      [-90, -60],
      [127, -89],
    ]) {
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(x, y)
      c.stroke()
    }
    c.fillStyle = '#aa6127'
    c.beginPath()
    c.arc(0, 0, 16, 0, 7)
    c.fill()
  })
  for (let side of [-1, 1]) {
    let x = marketX(side > 0 ? 25 : 9)
    for (let k of [-1, 1]) {
      let face = mesh(
        new T.CircleGeometry(0.902, 48),
        new T.MeshBasicMaterial({ map: dial }),
        x + 0.117 * k,
        3.54,
        -3,
      )
      face.rotation.y = (k * pi) / 2
      rim(x + 0.119 * k, 3.54, -3, 0.948, 0.058, iron, 0, pi / 2)
    }
  }
  // Hand-painted motifs repeat at the base of the portal.
  for (let s of [-1, 1]) {
    for (let x of [s * (groveX - 0.77), s * (groveX + 0.01)]) {
      box(0x947546, x, 0.326, -6.035, 0.509, 0.27, 0.069)
      box(blue, x, 0.326, -5.995, 0.455, 0.22, 0.043)
      box(cream, x, 0.326, -5.965, 0.137, 0.137, 0.023, 0, 0, pi / 4)
    }
  }
  for (let x of [-21.1, -17.1, -13, -8.84].map(cafeX)) {
    for (let h of [0.51, 1.65, 2.24]) box(0xba854b, x, h, -2.551, 0.595, 0.06, 0.084)
  }
  for (let x of [-19, -13].map(cafeX)) {
    for (let s of [-1, 1]) {
      let u = x + s * 1.42
      for (let k = 0; k < 4; k++)
        box(k % 2 ? 0x3387a3 : cream, u + 0.085 * k - 0.131, 0.586, 0.35, 0.065, 0.027, 0.55)
      for (let dx of [-1, 1]) cyl(u + dx * 0.298, 0.479, 0.35, 0.021, 0.119, brass)
    }
    for (let a = 0; a < 12; a++) {
      let angle = (a * pi) / 6
      rod([x, 2.369, 0.35], [x + 1.624 * sin(angle), 2.616, 0.35 + 1.624 * cos(angle)], 0.012, wood)
    }
  }
  // Contact shading painted in a single map at the paving and mosaic scale.
  const ao = texture(2048, (ctx, n) => {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, n, n)
    function spot(x, z, w, h, strength) {
      ctx.save()
      ctx.translate(((x + 40) / 80) * n, ((z + 22) / 32) * n)
      ctx.scale((w * n) / 80, (h * n) / 32)
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(59,37,38,' + strength + ')')
      gr.addColorStop(0.49, 'rgba(72,53,64,' + strength * 0.37 + ')')
      gr.addColorStop(1, 'rgba(84,52,38,0)')
      ctx.fillStyle = gr
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    for (let [g, arr] of batches)
      for (let [matrix] of arr) {
        let e = matrix.elements,
          h = Math.abs(e[5]),
          x = e[12],
          y = e[13],
          z = e[14]
        if ((g !== cube && g !== cylinder) || Math.abs(x) > 33 || z < -14 || y < 0.04 || y > 0.54 * h + 0.32) continue
        let a = Math.abs(e[0]),
          b = Math.abs(e[10])
        if (a > 17 || b > 11) continue
        spot(x, z, a * 0.88 + 0.48, b * 0.85 + 0.48, 0.54)
        spot(x, z, a * 0.66 + 0.12, b * 0.59 + 0.12, 0.64)
      }
    spot(cafeX(-15), -5, 12, 6, 0.66)
    spot(marketX(17), -2, 13, 7, 0.54)
    for (let x of [-19, -13].map(cafeX)) spot(x, 0.35, 2.4, 2.4, 0.43)
    for (let x of [-4.45, 4.45, -groveX, groveX]) spot(x, -6.7, 1.33, 1.41, 0.62)
  })
  ao.colorSpace = T.NoColorSpace
  for (let surface of [ground, disk]) {
    surface.material.onBeforeCompile = (sh) => {
      sh.uniforms.shadeMap = { value: ao }
      sh.vertexShader =
        'varying vec3 site;\n' +
        sh.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n site=(modelMatrix*vec4(position,1.)).xyz;',
        )
      sh.fragmentShader =
        'uniform sampler2D shadeMap;varying vec3 site;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   diffuseColor.rgb*=texture2D(shadeMap,vec2(.5+site.x/80.,1.-(site.z+22.)/32.)).rgb;
   `,
        )
    }
  }
  // Fallen flower petals
  for (let i = 0; i < 420; i++) {
    let x = rnd() > 0.4 ? cafeX(-21.6) + rnd() * 13 : marketX(9) + 16 * rnd(),
      z = x > 0 ? 3.6 + rnd() * 1.34 : -2.16 + rnd() * 3
    obj(twig, pick([0xfe7ca2, 0xc51552, 0xde4788]), x, 0.024, z, 0.047, 0.007, 0.028, 0, rnd() * pi)
  }
  await stage('plaza')
  const coast = buildCoast({
    plant: trees.plant,
    cityLight,
    gradeHill,
    waves,
    quayBeds,
    quayLamps,
    T,
    scene,
    noiseField,
    box,
    cyl,
    rod,
    ball,
    leaf,
    cluster,
    swags,
    rim,
    obj,
    cone,
    twilight,
    texture,
    // The last boulders of the east bluff would lie across the road that ends there.
    clearRock: (x, z, r) => clearRock(x, z, r) || Math.hypot(x - 73.5, z + 15.6) < 3,
  })
  const animateHarbour = harbourLine({ T, scene, box, cyl, ball, rod, cluster, twilight, noiseField, cityLight })
  // The west shore districts replace the thicket on their own ground, then build over it.
  for (const [kind, list] of garden) garden.set(kind, list.filter((m) => {
    const e = m.elements
    return !districtClearing(e[12], e[13], e[14], Math.max(0.6, Math.hypot(e[0], e[1], e[2]) * 0.51))
  }))
  for (const [g, list] of batches) batches.set(g, list.filter(([m]) => !districtClearing(m.elements[12], m.elements[13], m.elements[14])))
  trees.clear(districtClearing)
  await stage('coast')
  const animateDistricts = buildDistricts({
    plant: trees.plant,
    T, scene, box, cyl, rod, ball, cluster, swags, rim, obj, cone, paving, kit: coast.kit,
    clock: seaTime, noiseField, twilight, cityLight,
  })
  coast.kit.chimneys.splice(0, Infinity, ...coast.kit.chimneys.filter(p => !districtClearing(...p)))
  await stage('near districts')

  Object.assign(reflections.surfaces, { water, ground, disk })
  async function populate(options) {
    const extension = await addDistricts(T, scene, coast.kit, trees.plant, {
      cityLight, stage, pause: () => {}, ...options,
      batch: { box, cyl, ball, rod, cluster, obj, cone, rim, leaf },
      clock: seaTime, twilight, noise: noiseField,
    })
    water.material.uniforms.islands.value = extension.texture
    reflectedDetails.push(...extension.details)
    return extension
  }

  return {
    detail, cityLight, populate, foliage, coast, trees, garden, batches, twilight, texture, noiseField, rnd,
    cube, sphere, cylinder, cone, ico, cut, hallBays, hallPosts, hallRows, stallRows, quayBeds, quayLamps,
    sky, water, disk, ground, dust, prior, mirrorCam, wetVP, wetRT, reflectedDetails, reflect,
    animateDistricts, animateHarbour, seaBreeze,
  }
}
