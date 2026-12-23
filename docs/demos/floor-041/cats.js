import { cafeX, marketX } from './plaza.js'
// Local +Z points towards the nose. All dimensions are in metres before scaling.
// A small hashing generator, so neighbouring cats do not draw related numbers.
export function mulberry(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

// Ground bounds [west, east, north, south] are clear of furniture. The only
// excursions outside them are reversible jumps from a designated approach.
// Seats match town.bench / chair, the portal's top step and the pier's rope coil.
function bench(x, side) {
  return { from: [x + side * 1.65, 8.34], to: [x, 8.34, 0.468], clearance: 0.58, facing: -side * 1.1, view: -side * 0.32 }
}
function chair(x, side) {
  return { from: [x, 0.35 + side * 1.58], to: [x, 0.35, 0.6], clearance: 0.48, facing: side > 0 ? 0 : Math.PI, view: side > 0 ? 0.45 : 2.65 }
}
function stairs(x) {
  return { from: [x, -4.86], to: [x, -6.96, 0.69], clearance: 0.35, facing: Math.sign(x) * 0.36, view: Math.sign(x) * 0.8 }
}
export const residents = [
  ['潮尾', 'Tide', '看船椅', 'Harbour bench', [0.6, 4.48, 5.1, 8.47], bench(6, -1)],
  ['白桃', 'Peach', '浪紋廣場東側', 'East mosaic', [1.4, 5.9, 0.4, 4.3]],
  ['泡芙', 'Puff', '咖啡屋東座', 'East terrace', [cafeX(-14.7), cafeX(-9.5), 1.9, 4.6], chair(cafeX(-11.58), 1)],
  ['月光', 'Luna', '轉移門東階', 'East gate steps', [0.65, 3.7, -4.91, -0.6], stairs(1.28)],
  ['橘皮', 'Zest', '西岸長椅', 'West bench', [-5.5, -0.5, 5, 8.46], bench(-7, 1)],
  ['茉莉', 'Jasmine', '市集東椅', 'Market bench', [18.2, 22.52, 4.3, 8.55], bench(24, -1)],
  ['海鹽', 'Salt', '香料走廊', 'Spice aisle', [marketX(9.6), marketX(16.5), -3.6, -2.3]],
  ['石墨', 'Slate', '咖啡屋西座', 'West terrace', [cafeX(-20.9), cafeX(-15.65), 1.9, 4.8], chair(cafeX(-20.42), 1)],
  ['鮮奶', 'Milk', '遮陽傘下', 'Parasol seat', [cafeX(-16.1), cafeX(-14.1), -5.8, -1.18], chair(cafeX(-14.42), -1)],
  ['小麥', 'Wheat', '檸檬港灣', 'Lemon quay', [12.4, 16.1, 4.8, 8.65]],
  ['墨豆', 'Bean', '花攤小徑', 'Florist walk', [16.5, 20.2, 4.4, 6.8]],
  ['雲朵', 'Cloud', '轉移門西階', 'West gate steps', [-3.8, -0.6, -4.91, -0.6], stairs(-1.32)],
  ['珍珠', 'Pearl', '花岸長椅', 'Garden bench', [-21.5, -16.5, 5.65, 8.55], bench(-23, 1)],
  ['紙船', 'Skiff', '麵包走廊', 'Baker’s aisle', [marketX(17.5), marketX(24.4), -3.6, -2.3]],
  ['杏桃', 'Apricot', '浪紋廣場西側', 'West mosaic', [-5.5, 0.45, 0.55, 4.25]],
  ['雪糕', 'Snow', '棧橋木桶', 'Pier keg', [-0.32, 1.12, 16.6, 21.6],
    { from: [0.34, 18.7], to: [-1.26, 18.7, 1.301], clearance: 0.36, facing: -0.48, view: 0.29 }],
].map(([name, en, area, areaEn, bounds, perch]) => ({ name, en, area, areaEn, bounds, perch }))

export const catActions = {
  jump: ['跳躍', 'Jump'], walk: ['散步', 'Walk'], trot: ['小跑', 'Trot'], pounce: ['撲蝶', 'Pounce'],
  groom: ['洗臉', 'Groom'], stretch: ['伸展', 'Stretch'], sniff: ['嗅聞', 'Sniff'], sit: ['坐下', 'Sit'],
  loaf: ['趴睡', 'Loaf'], look: ['張望', 'Look around'], stand: ['站立', 'Stand'],
}

export function coastalCats({ T, scene, cam, rnd = mulberry(41), walkable = () => true }) {
  const { sin, cos, PI: pi } = Math,
    V = T.Vector3
  const { clamp, lerp, smoothstep, euclideanModulo: mod } = T.MathUtils
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#482913aa')
  gradient.addColorStop(1, '#48291300')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const shadow = new T.CanvasTexture(canvas)
  shadow.colorSpace = T.SRGBColorSpace
  // A shared feline rig. Coordinates use metres; local +Z is the nose.
  const cats = [],
    coats = [
      0xfffaf4, 0xfffdf5, 0xfaf6ee, 0xfffbf4, 0xe39952, 0xfffefe, 0xf5f4eb, 0x9297a0, 0xfffef7, 0xfffaf4, 0x443f4b,
      0xfffdf6, 0xfafaff, 0xfff9ef, 0xe7a155, 0xfffefa,
    ]
  const iris = [0xd89935, 0x66b4b5, 0x96b55b, 0x5ea1c3]

  // Paint in the undeformed surface coordinates. Stripes follow the skin even at grazing angles.
  function coatMaterial(paint = '', vertexColors = false, body = false) {
    const material = new T.MeshLambertMaterial({ emissive: 0x120f19, vertexColors })
    material.customProgramCacheKey = () => paint + body
    material.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'varying vec3 furPoint;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfurPoint=position;')
      if (body)
        sh.vertexShader =
          'attribute vec3 rest;\n' +
          sh.vertexShader.replace('furPoint=position;', 'furPoint=rest-vec3(0.,.239,0.);')
      if (vertexColors && !body && paint) {
        sh.vertexShader =
          'varying vec3 instanceTint;\n' +
          sh.vertexShader.replace('furPoint=position;', 'furPoint=position; instanceTint=instanceColor;')
        sh.fragmentShader = 'varying vec3 instanceTint;\n' + sh.fragmentShader
      }
      sh.fragmentShader =
        'varying vec3 furPoint;\n' +
        sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + paint).replace(
          '#include <opaque_fragment>',
          `
 float velvet=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=vec3(1.,.81,.64)*velvet*.19*diffuseColor.rgb;
 #include <opaque_fragment>`,
        )
    }
    return material
  }
  const pinna = coatMaterial(
    `
 float pink=1.-vColor.g/instanceTint.g;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.36,.34),min(1.,pink*1.42));
`,
    true,
  )
  const plain = coatMaterial(),
    colored = coatMaterial('', true)
  const stripe = `
 vec3 p=furPoint;
 vec3 ink=diffuseColor.rgb*(diffuseColor.r>diffuseColor.b ? vec3(.52,.34,.36) : vec3(.4,.44,.50));
 float line=0.;
`
  const bodyPaint =
    stripe +
    `
 // Five gently hooked, unequal saddle stripes taper down the flanks.
 for(int i=0;i<5;i++){
 float k=float(i);
 float h=smoothstep(-.027+.029*cos(4.*k),.119,p.y);
 float bend=(1.-h)*(.015*sin(1.62*k)-.01)+.005*sin(42.*p.y+k);
 float w=(.011+.004*cos(2.4*k))*sqrt(h);
 float d=abs(p.z+.164-.067*k-bend);
 line=max(line,(1.-smoothstep(w-.001,w+.0017,d))*smoothstep(.014,.097,h));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,ink,line*.90);
`
  const bibPaint = `

 float bib=smoothstep(.149,.157,furPoint.z-.52*abs(furPoint.x)-.45*furPoint.y)
   *(1.-smoothstep(.053,.102,furPoint.y));
 float belly=(1.-smoothstep(-.12,-.078,furPoint.y))*(1.-smoothstep(.043,.102,abs(furPoint.z)));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.88,.73),max(bib,belly));
`
  const facePaint =
    stripe +
    `
 float x=abs(p.x);
 float h=smoothstep(.033,.108,p.y-0.19*x);
 float brow=min(x,abs(x-.023-.17*p.y));
 line=(1.-smoothstep(.010*h,.010*h+.002,brow))*smoothstep(.0,.08,h)*smoothstep(-.034,.04,p.z);
 for(int i=0;i<2;i++){
 float k=float(i);
 float d=abs(p.y-.007+.021*k-.19*(.025-p.z)+.003*sin(42.*p.z));
 float thick=.009*smoothstep(-.024,.012,p.z)*(1.-smoothstep(.023,.082-k*.012,p.z));
 line=max(line,(1.-smoothstep(thick,thick+.0016,d))*smoothstep(.0001,.001,thick)*smoothstep(.086,.105,x));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,ink,.92*line);
`
  const chinPaint = `
 float cheek=1.-smoothstep(-.044,-.040,furPoint.y+.25*abs(furPoint.x)-.018*exp(-900.*furPoint.x*furPoint.x));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.89,.76),cheek*smoothstep(.016,.069,furPoint.z));
`
  const socks = `
 float sock=1.-smoothstep(-.15,-.138,furPoint.y);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.995,.899,.797),sock);
`
  const solid = coatMaterial('', true, true),
    saddle = coatMaterial(bodyPaint + bibPaint + socks, true, true)
  const bibOnly = coatMaterial(bibPaint + socks, true, true)
  // Closed rings with a welded angular seam. The same topology is used by the moving limbs.
  function connect(index, first, rings, n) {
    for (let r = 1; r < rings; r++)
      for (let j = 0; j < n; j++) {
        const a = first + (r - 1) * n + j,
          b = first + (r - 1) * n + ((j + 1) % n)
        index.push(a, b, a + n, b, b + n, a + n)
      }
  }
  function loft(n, count, sample) {
    const g = new T.BufferGeometry(),
      verts = [],
      idx = [],
      colors = []
    for (let k = 0; k < count; k++)
      for (let j = 0; j < n; j++) {
        const [x, y, z, c] = sample(k / (count - 1), (2 * pi * j) / n)
        verts.push(x, y, z)
        if (c) colors.push(c.r, c.g, c.b)
      }
    connect(idx, 0, count, n)
    g.setIndex(idx)
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    if (colors.length) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  // The whole body, from the collar through the shoulders to the pads, is one
  // surface. A smooth distance field provides continuous blends at the joints.
  function field(x, y, z) {
    const X = Math.abs(x)
    function ell(a, b, c, w, h, d) {
      const u = (X - a) / w,
        v = (y - b) / h,
        q = (z - c) / d
      return (Math.sqrt(u * u + v * v + q * q) - 1) * Math.min(w, h, d)
    }
    function join(a, b, r) {
      const k = Math.max(0, r - Math.abs(a - b))
      return Math.min(a, b) - (k * k) / (4 * r)
    }
    const back = z < 0,
      s = back ? -1 : 1
    const belly = ell(0, 0.239, -0.016, 0.112, 0.121, 0.234)
    const rump = ell(0, 0.248, -0.147, 0.113, 0.125, 0.131)
    const neck = ell(0, 0.277, 0.148, 0.099, 0.139, 0.11)
    const body = join(join(belly, rump, 0.027), neck, 0.039)
    // Rounded shoulder blades, forward stifles and backward-pointing hocks.
    const thigh = back
      ? ell(0.064, 0.192, -0.123, 0.055, 0.104, 0.071)
      : ell(0.061, 0.192, 0.134, 0.046, 0.103, 0.051)
    const knee = back
      ? ell(0.065, 0.128, -0.138, 0.037, 0.048, 0.055)
      : ell(0.064, 0.145, 0.131, 0.038, 0.06, 0.042)
    const shin = back
      ? ell(0.063, 0.086, -0.174, 0.03, 0.066, 0.033)
      : ell(0.061, 0.085, 0.139, 0.032, 0.083, 0.034)
    const ankle = ell(0.06, 0.049, s * 0.152 - 0.012, 0.03, 0.041, 0.034)
    const leg = join(join(thigh, knee, 0.019), join(shin, ankle, 0.013), 0.012)
    // A continuous instep with shallow furrows between the toes and a flat sole.
    const toe = z - s * 0.152
    const split = Math.abs(X - 0.06) - 0.012
    const furrow = 0.004 * Math.exp((-split * split) / 0.000009) * smoothstep(toe, 0.022, 0.05)
    const foot = Math.max(ell(0.06, 0.024, s * 0.152, 0.039, 0.029, 0.054) + furrow, -y)
    return join(body, join(leg, foot, 0.013), 0.022)
  }

  // Surface nets. Each mixed cell contributes one vertex at the average of its
  // crossing points. Share this neutral mesh across all cats at each resolution.
  function neutral(step) {
    const nx = Math.ceil(0.34 / step),
      ny = Math.ceil(0.52 / step),
      nz = Math.ceil(0.66 / step)
    const fieldAt = new Float32Array(nx * ny * nz),
      ids = new Int32Array(fieldAt.length)
    const axis = [1, nx, nx * ny],
      corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
    const indices = [],
      points = []
    const ox = (-step * (nx - 1)) / 2,
      oy = -step * 2.5,
      oz = -0.331
    let n = 0
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) fieldAt[n++] = field(i * step + ox, j * step + oy, k * step + oz)
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const q = i + nx * (j + k * ny)
          let mask = 0
          for (let c = 0; c < 8; c++) if (fieldAt[q + corners[c]] < 0) mask |= 1 << c
          if (mask === 0 || mask === 255) continue
          ids[q] = points.length / 3
          let u = 0,
            v = 0,
            w = 0,
            count = 0
          for (let c = 0; c < 8; c++)
            for (let a = 0; a < 3; a++) {
              const b = c | (1 << a)
              if (c === b || (((mask >> c) ^ (mask >> b)) & 1) === 0) continue
              const f = fieldAt[q + corners[c]],
                g = fieldAt[q + corners[b]]
              const t = f / (f - g)
              u += (c & 1) + (a === 0 ? t : 0)
              v += ((c >> 1) & 1) + (a === 1 ? t : 0)
              w += (c >> 2) + (a === 2 ? t : 0)
              count++
            }
          points.push((i + u / count) * step + ox, (j + v / count) * step + oy, (k + w / count) * step + oz)
          for (let a = 0; a < 3; a++) {
            if (!((mask ^ (mask >> (1 << a))) & 1)) continue
            const s = axis[(a + 1) % 3],
              t = axis[(a + 2) % 3]
            const A = ids[q],
              B = ids[q - s],
              C = ids[q - s - t],
              D = ids[q - t]
            if (mask & 1) indices.push(A, B, C, A, C, D)
            else indices.push(A, D, C, A, C, B)
          }
        }
    const g = new T.BufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.computeVertexNormals()
    return g
  }
  const detailed = neutral(0.005),
    far = neutral(0.013)
  // Bind by side and height. The sole is rigid in stance, the wrist twists above
  // it, then weights fall away through the shoulder into the moving spine.
  function bodyMesh(cat, bind) {
    const g = bind.clone(),
      pos = g.attributes.position,
      rest = bind.attributes.position
    g.setAttribute('rest', rest)
    pos.setUsage(T.DynamicDrawUsage)
    g.attributes.normal.setUsage(T.DynamicDrawUsage)
    const mat = cat.tabby ? saddle : cat.i === 10 ? bibOnly : solid
    const skin = new T.Mesh(g, mat)

    skin.frustumCulled = false
    skin.visible = false
    // These colours are in linear space.
    const colors = new Float32Array(pos.count * 3)
    const shade = new T.Color(cat.coat)
    for (let k = 0; k < pos.count; k++) shade.toArray(colors, k * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    scene.add(skin)
    return skin
  }
  // Same area-weighted result as computeVertexNormals(), without a method call
  // per component. Every visible cat needs this whenever its skin moves.
  function relight(geo) {
    const p = geo.attributes.position.array, n = geo.attributes.normal.array, ix = geo.index.array
    n.fill(0)
    for (let i = 0; i < ix.length; i += 3) {
      const a = 3 * ix[i], b = 3 * ix[i + 1], c = 3 * ix[i + 2]
      const ux = p[c] - p[b], uy = p[c + 1] - p[b + 1], uz = p[c + 2] - p[b + 2]
      const vx = p[a] - p[b], vy = p[a + 1] - p[b + 1], vz = p[a + 2] - p[b + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      n[a] += x; n[a + 1] += y; n[a + 2] += z
      n[b] += x; n[b + 1] += y; n[b + 2] += z
      n[c] += x; n[c + 1] += y; n[c + 2] += z
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l
    }
    geo.attributes.normal.needsUpdate = true
  }
  function follow(mesh, root) {
    mesh.position.copy(root.position)
    mesh.rotation.copy(root.rotation)
    mesh.scale.copy(root.scale)
  }
  function deform(cat, mesh) {
    const { body, legs } = cat,
      geo = mesh.geometry
    const target = geo.attributes.position,
      bind = geo.attributes.rest
    const dy = body.position.y - 0.239,
      dx = body.position.x
    for (let i = 0; i < bind.count; i++) {
      const x = bind.getX(i),
        y = bind.getY(i),
        z = bind.getZ(i)
      const leg = legs[(x < 0 ? 0 : 2) + (z < 0 ? 0 : 1)],
        p = leg.paw.position
      const ex = x - leg.side * 0.06,
        ez = z - leg.end * 0.152
      const influence = smoothstep(Math.abs(z), 0.023, 0.092) * smoothstep(Math.abs(x), 0.001, 0.029)
      // A folded leg hands its upper half to the body, so the haunch or chest can sink onto it.
      const weight =
        influence * (1 - smoothstep(y, 0.048, 0.256)) * (1 - (leg.fold || 0) * smoothstep(y, 0.035, 0.13))
      const twist = influence * (1 - smoothstep(y, 0.046, 0.111))
      const flexion = influence * smoothstep(y, 0.045, 0.118) * (1 - smoothstep(y, 0.12, 0.237))
      const roll = body.rotation.z
      const bob = dy + x * roll - z * body.rotation.x
      target.setXYZ(
        i,
        x +
          (dx - (y - 0.239) * roll) * (1 - weight) +
          weight * (p.x - leg.side * 0.06) +
          twist * (leg.ca * ex + leg.sa * ez),
        y + bob * (1 - weight) + (p.y - 0.025) * weight - twist * leg.curl * ez,
        z +
          weight * (p.z - leg.end * 0.152) +
          twist * (leg.ca * ez - leg.sa * ex) -
          leg.end * flexion * leg.lift * 0.023,
      )
    }
    target.needsUpdate = true
    relight(geo)
  }

  function earShell(side) {
    const cream = new T.Color(0xffffff),
      peach = new T.Color(0xffaaa7),
      deep = new T.Color(0xc65e68)
    return loft(40, 25, (t, a) => {
      const u = sin(t * pi * 0.5),
        rim = Math.sqrt(Math.max(0.0001, 1 - u ** 1.55))
      const w = 0.063 * rim * (1 - 0.42 * u),
        d = 0.034 * rim
      const panel =
        smoothstep(-sin(a), 0.64 + 0.32 * smoothstep(u, 0.53, 0.94), 0.99) *
        smoothstep(u, 0.14, 0.39) *
        (1 - smoothstep(u, 0.81, 0.91))
      const tint = cream.clone().lerp(deep.clone().lerp(peach, u), panel)
      return [side * 0.044 * u + w * cos(a), 0.113 * u, -0.014 * u - d * sin(a) - 0.012 * panel, tint]
    })
  }
  const shells = [earShell(-1), earShell(1)]

  const glass = coatMaterial(`
 vec2 uv=furPoint.xy;
 float r=length(uv);
 vec3 rim=vec3(.034,.021,.04);
 vec3 iris=diffuseColor.rgb*mix(1.33,.18,smoothstep(-.74,.86,uv.y));
 vec3 pupil=mix(vec3(.018,.031,.058),vec3(.008,.011,.027),smoothstep(-.4,.84,uv.y));
 float d=length((uv-vec2(0.,.028))*vec2(1.66,1.39));
 vec3 eye=mix(pupil,iris,smoothstep(.93,1.,d));
 eye=mix(eye,rim,smoothstep(.79,.88,r+.122*uv.y));
 eye+=vec3(.41,.32,.22)*(1.-smoothstep(.0,.095,abs(r-.713)))*smoothstep(.45,.81,-uv.y);
 eye=mix(eye,vec3(1.4),1.-smoothstep(.191,.225,length(uv-vec2(-.27,.35))));
 eye=mix(eye,vec3(.74,1.,1.18),1.-smoothstep(.068,.102,length(uv-vec2(.31,-.35))));
 diffuseColor.rgb=eye;
`)
  const nose = loft(20, 13, (t, a) => {
    const u = (t - 0.5) * pi * 0.999
    return [0.013 * cos(u) * cos(a) * (1 + 0.51 * sin(u)), 0.008 * sin(u), -0.007 * cos(u) * sin(a)]
  })
  // Shape the bridge, whisker pads, cheekbones and chin directly in the facial
  // surface. All markings use the same coordinates, including the little mouth.
  function headSurface(t, a) {
    const b = (t - 0.5) * pi * 0.99997,
      v = sin(b),
      r = cos(b)
    const y = 0.115 * v
    const fullness = 1 + 0.092 * Math.exp(-12 * (v + 0.31) ** 2) - 0.038 * Math.exp(-20 * (v - 0.24) ** 2)
    const x = 0.135 * r * cos(a) * fullness
    const front = smoothstep(-sin(a), 0.24, 0.94)
    const bump = (u, h, w, d) => Math.exp(-(((Math.abs(x) - u) / w) ** 2 + ((y - h) / d) ** 2))
    const bridge = 0.012 * bump(0, -0.015, 0.026, 0.048)
    const muzzle = 0.03 * bump(0.021, -0.046, 0.039, 0.03)
    const chin = 0.022 * bump(0.004, -0.076, 0.058, 0.029)
    const sockets = -0.006 * bump(0.057, -0.002, 0.028, 0.026)
    const forehead = 0.006 * bump(0.012, 0.042, 0.082, 0.06)
    const z = -0.118 * r * sin(a) + front * (bridge + muzzle + chin + sockets + forehead)
    return [x, y, z]
  }
  // The gallery and close-ups retain the full facial relief. Sample the same
  // surface more sparsely beyond the existing whisker/eye detail cutoff.
  const skull = loft(108, 73, headSurface)
  const distantSkull = loft(28, 19, headSurface)
  const details = `
 vec2 cheekUV=vec2(abs(furPoint.x),furPoint.y);
 float mask=smoothstep(.032,.085,furPoint.z);
 vec2 uv=cheekUV;
 float blush=exp(-dot((uv-vec2(.081,-.031))/vec2(.023,.012),(uv-vec2(.081,-.031))/vec2(.023,.012)));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.36,.34),blush*mask*.32);
 float lip=abs(uv.y+.054+.004*sin(uv.x*175.));
 float smile=(1.-smoothstep(.00065,.00195,lip))*(1.-smoothstep(.018,.020,uv.x));
 float philtrum=(1.-smoothstep(.0005,.0016,uv.x))*smoothstep(-.056,-.054,uv.y)*(1.-smoothstep(-.047,-.044,uv.y));
 float freckles=0.;
 for(int i=0;i<3;i++){
 float k=float(i);
 vec2 freckle=vec2(.030+.008*k,-.043+.003*cos(k*3.));
 freckles+=1.-smoothstep(.00072,.0015,distance(uv,freckle));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.062,.064),mask*max(.38*freckles,max(smile,philtrum)));
 float browMark=length((uv-vec2(.061,.037))/vec2(.014,.0048));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.84,.61),mask*(1.-smoothstep(.51,1.,browMark))*.59);
`
  const whiteFace = coatMaterial(details)
  const tideFace = coatMaterial(
    `
 float edge=furPoint.y-.058-.38*(furPoint.x+.063)+.007*sin(71.*furPoint.x);
 float cap=smoothstep(-.003,.003,edge)*(1.-smoothstep(-.083,-.017,furPoint.x));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.26,.34),cap);
` + details,
  )
  const blaze = coatMaterial(facePaint + chinPaint + details),
    chinOnly = coatMaterial(chinPaint + details)
  function eyeShape(side) {
    return loft(48, 25, (t, a) => {
      const b = (t - 0.5) * pi * 0.999,
        r = cos(b)
      const x = r * cos(a),
        u = sin(b)
      return [x, u * (1 - 0.15 * x * x) + side * x * 0.135, -r * sin(a) - 0.36 * x * x]
    })
  }
  const eyeShells = [eyeShape(-1), eyeShape(1)]
  const whiskers = []
  for (const side of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const y = -0.044 - k * 0.005
      const curve = new T.CatmullRomCurve3(
        [
          [0.039, y, 0.133],
          [0.085, y + 0.007 - k * 0.004, 0.121],
          [0.16 - k * 0.008, y + 0.014 - 0.016 * k, 0.088],
        ].map(([x, y, z]) => new V(side * x, y, z)),
      )
      whiskers.push(new T.TubeGeometry(curve, 14, 0.00074, 5, false))
    }
  function face(head, i, c, marked, tabby) {
    const ears = [],
      eyes = []
    add(head, skull, c, 0, 0, 0, 1, 1, 1, tabby ? blaze : marked ? chinOnly : i === 0 ? tideFace : whiteFace)
    for (const s of [-1, 1]) {
      const ear = joint(head, s * 0.068, 0.048, -0.008)
      ears.push({ ear, s })
      add(ear, shells[s < 0 ? 0 : 1], i === 0 && s < 0 ? 0x7e899c : c, 0, 0, 0, 1.06, 1.094, 1.08, pinna)
      const eye = joint(head, s * 0.055, -0.006, 0.1085)
      eye.rotation.y = s * 0.397
      eyes.push(eye)
      add(eye, eyeShells[s < 0 ? 0 : 1], iris[i % 4], 0, 0, 0, 0.0298, 0.0274, 0.0115, glass)
    }
    for (const g of whiskers) add(head, g, 0xf5e7d8, 0, 0, 0, 1, 1, 1, plain, true)
    add(head, nose, 0xb96463, 0, -0.041, 0.147, 0.7, 0.68, 0.56)
    return { eyes, ears }
  }

  // Instance fixed shapes by surface and material. Near-only details disappear past nine metres.
  const batches = new Map()
  function joint(parent, x = 0, y = 0, z = 0) {
    const o = new T.Object3D()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  function add(parent, g, c, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, mat = plain, near = false) {
    const o = joint(parent, x, y, z)
    o.scale.set(w, h, d)
    const key = g.id + '-' + mat.id
    if (!batches.has(key)) batches.set(key, { g, mat, parts: [] })
    batches.get(key).parts.push({ o, c: new T.Color(c), id: cats.length, near })
    return o
  }

  // Wandering. Each cat keeps a short trail of where it has walked and where it is about to
  // walk, so the stepping code can place every paw on ground the cat actually crosses.
  const wrap = (a) => mod(a + pi, 2 * pi) - pi
  function trailPose(cat, d) {
    const trail = cat.trail
    if (d <= trail[0].d) return trail[0]
    const last = trail[trail.length - 1]
    if (d >= last.d) return last
    let lo = 0,
      hi = trail.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (trail[m].d <= d) lo = m
      else hi = m
    }
    const a = trail[lo],
      b = trail[hi],
      f = (d - a.d) / (b.d - a.d)
    return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), yaw: lerp(a.yaw, b.yaw, f) }
  }
  // The approach is steerable, the leap is not. Clip the Bezier control
  // point to the territory so the entire walk stays inside its rectangle.
  function planWalk(cat, target) {
    const R = cat.rand, { size, home } = cat
    const [west, east, north, south] = home.bounds
    const here = trailPose(cat, cat.travel)
    for (let tries = 0; tries < 24; tries++) {
      const [tx, tz] = target || [lerp(west, east, R()), lerp(north, south, R())]
      const L = Math.hypot(tx - here.x, tz - here.z)
      if (!target && (L < 1.25 || L > 4.2)) continue
      if (L < 0.02) return false
      const heading = Math.atan2(tx - here.x, tz - here.z)
      const yaw = heading + clamp(wrap(here.yaw - heading), -0.9, 0.9)
      const k = tries < 8 ? Math.min(0.85, L * 0.45) : 0
      const cx = clamp(here.x + sin(yaw) * k, west, east)
      const cz = clamp(here.z + cos(yaw) * k, north, south)
      const n = Math.ceil(L / 0.05) + 6
      const trail = [{ ...here, d: cat.travel, yaw }]
      for (let j = 1; j <= n; j++) {
        const u = j / n, w = 1 - u
        const x = w * w * here.x + 2 * w * u * cx + u * u * tx
        const z = w * w * here.z + 2 * w * u * cz + u * u * tz
        const prev = trail[trail.length - 1]
        const dx = x - prev.x, dz = z - prev.z, step = Math.hypot(dx, dz)
        if (step < 1e-6) continue
        const sx = dz / step * 0.15 * size, sz = -dx / step * 0.15 * size
        if (!walkable(x, z) || !walkable(x + sx, z + sz) || !walkable(x - sx, z - sz)) break
        trail.push({ x, z, d: prev.d + step, yaw: prev.yaw + wrap(Math.atan2(dx, dz) - prev.yaw) })
      }
      const end = trail[trail.length - 1]
      if (Math.hypot(tx - end.x, tz - end.z) > 1e-5) continue
      cat.trail = trail
      cat.end = end.d
      const trot = R() < (target ? 0.68 : 0.38)
      cat.pace = (trot ? 1.24 : cat.pace0) * size
      cat.stride = (trot ? 0.46 : 0.34) * size
      cat.base = cat.travel
      cat.act = trot ? 'trot' : 'walk'
      cat.approaching = !!target
      return true
    }
    return false
  }
  function floorY(x, z) {
    if (z > 10) return 0.042
    if (x * x + (z - 0.4) ** 2 < 6.55 ** 2) return 0.016
    if (z > 8.52 || (Math.abs(z - 4.19) < 0.185 && Math.abs(x - 17) < 6.5)) return 0.023
    return 0
  }
  function footprint(cat, leg, d) {
    const { x, z, yaw } = trailPose(cat, d)
    const lateral = leg.side * 0.06 * cat.size,
      forward = leg.end * 0.152 * cat.size
    const X = x + cos(yaw) * lateral + sin(yaw) * forward,
      Z = z + cos(yaw) * forward - sin(yaw) * lateral
    return { x: X, z: Z, y: cat.preview ? 0 : floorY(X, Z), yaw }
  }
  const duty = 0.62
  function step(cat, leg) {
    const { stride, travel, root, size } = cat,
      yaw = root.rotation.y,
      base = cat.base || 0
    // Steps count from where the current stride began, so a new pace never moves old footprints.
    const cycle = (travel - base) / stride + leg.beat,
      index = Math.floor(cycle),
      phase = cycle - index
    // Hold one world pose through stance. Only interpolate after toe-off.
    const d = base + (index - leg.beat + duty * 0.5) * stride
    const from = footprint(cat, leg, d)
    const u = clamp((phase - duty) / (1 - duty), 0, 1)
    const to = u > 0 ? footprint(cat, leg, d + stride) : from
    const f = u * u * (3 - 2 * u),
      lift = sin(pi * u) ** 2
    const dx = (lerp(from.x, to.x, f) - root.position.x) / size
    const dz = (lerp(from.z, to.z, f) - root.position.z) / size
    const dy = (lerp(from.y, to.y, f) - root.position.y) / size
    const paw = leg.paw
    paw.position.set(
      cos(yaw) * dx - sin(yaw) * dz,
      dy + 0.025 + lift * (leg.end > 0 ? 0.056 : 0.046),
      cos(yaw) * dz + sin(yaw) * dx,
    )
    paw.rotation.set(0.31 * lift * cos(pi * u), lerp(from.yaw, to.yaw, f) - yaw, 0, 'YXZ')
    leg.ca = cos(paw.rotation.y) - 1
    leg.sa = sin(paw.rotation.y)
    leg.curl = sin(paw.rotation.x)
    leg.lift = lift
    leg.planted = phase <= duty
  }

  // Behaviour. A cat strolls somewhere, then stands, looks about, sniffs, sits, grooms,
  // loafs or stretches for a while before setting off again. Each pose is a set of targets
  // the body eases towards, so one action flows into the next.
  const rest = {
    lower: 0,
    pitch: 0,
    headX: 0.037,
    headY: 0,
    headZ: 0,
    swish: 1,
    wrap: 0,
    drop: 0,
    up: 0,
    eyes: 1,
    hind: 0,
    fore: 0,
  }
  const still = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  const lasting = { stand: [0.6, 1], look: [1.2, 2.4], sniff: [1, 2], sit: [2, 4], groom: [2, 4], loaf: [3, 5], stretch: [2.8, 2.8] }
  function pause(cat, choices) {
    cat.act = choices[Math.floor(cat.rand() * choices.length)]
    cat.left = lerp(...lasting[cat.act], cat.rand())
    cat.glance = 0
  }
  const groundPoint = ([x, z, y = floorY(x, z)]) => ({ x, y, z })
  // One ballistic arc through two different support heights. The apex
  // clears the higher surface by the specified amount in either direction.
  function leap(from, to, clearance) {
    const apex = Math.max(from.y, to.y) + clearance
    const flight = (Math.sqrt(2 * (apex - from.y)) + Math.sqrt(2 * (apex - to.y))) / Math.sqrt(9.81)
    return { from, to, flight, duration: 0.32 + flight + 0.26, yaw: Math.atan2(to.x - from.x, to.z - from.z) }
  }
  function sampleLeap(jump, elapsed) {
    const { from, to, flight, yaw } = jump
    const u = clamp((elapsed - 0.32) / flight, 0, 1)
    const lift = 4.905 * flight ** 2 * u * (1 - u)
    const x = lerp(from.x, to.x, u), z = lerp(from.z, to.z, u)
    const y = lerp(from.y, to.y, u) + lift
    const support = from.y > to.y ? (u < 0.2 ? from.y : to.y) : (u > 0.8 ? to.y : from.y)
    const crouch = sin(pi * clamp(elapsed / 0.32, 0, 1)) ** 2
    const land = sin(pi * clamp((elapsed - 0.32 - flight) / 0.26, 0, 1)) ** 2
    return { x, y, z, yaw, support, u, crouch, land }
  }
  function startLeap(cat) {
    const { home, rand: R } = cat
    const p = trailPose(cat, cat.travel)
    const from = { x: p.x, z: p.z, y: p.y ?? floorY(p.x, p.z) }
    let to
    if (home.perch) {
      to = groundPoint(cat.perched ? home.perch.from : home.perch.to)
    } else {
      // The butterfly darts towards a clear landing, never into another territory.
      const [w, e, n, s] = home.bounds
      for (let i = 0; i < 32; i++) {
        const a = R() * 2 * pi, d = 0.84 + R() * 0.7
        const x = p.x + d * sin(a), z = p.z + d * cos(a)
        if (x < w || x > e || z < n || z > s || !walkable(x, z)) continue
        to = groundPoint([x, z])
        break
      }
      if (!to) return false
    }
    cat.requested = false
    cat.jump = leap(from, to, home.perch?.clearance ?? 0.24)
    cat.elapsed = 0
    cat.act = home.perch ? 'jump' : 'pounce'
    return true
  }
  // A visitor can cue the next leap. Finish any stride and rise from
  // rest first, then use the same approach path as an autonomous jump.
  function cueJump(cat) {
    if (cat.jump || cat.requested) return
    cat.requested = true
    cat.roam = false
    cat.left = 0
    if (cat.act === 'walk' || cat.act === 'trot') {
      cat.end = Math.min(cat.end, cat.travel + cat.speed ** 2 / 4)
      cat.approaching = false
    }
  }
  function think(cat, dt) {
    const { home } = cat
    const walking = cat.act === 'walk' || cat.act === 'trot'
    if (cat.jump) {
      const jump = cat.jump
      // Finish the turn before pushing off, including on the return trip.
      if (Math.abs(wrap(jump.yaw - cat.yaw)) < 0.1) cat.elapsed += dt
      if (cat.elapsed >= jump.duration) {
        cat.trail = [{ ...jump.to, yaw: jump.yaw, d: cat.travel }]
        cat.jump = null
        cat.perched = !!home.perch && !cat.perched
        if (cat.perched) {
          cat.trail[0].yaw = home.perch.facing
          pause(cat, ['look', 'sit', 'groom', 'loaf'])
        } else {
          cat.roam = true
          pause(cat, ['stand', 'sniff'])
        }
      }
    } else if (walking) {
      const left = cat.end - cat.travel
      const aligned = Math.abs(wrap(trailPose(cat, cat.travel).yaw - cat.yaw)) < 0.38
      const want = aligned ? Math.min(cat.pace, Math.sqrt(4 * left)) : 0
      cat.speed += clamp(want - cat.speed, -3 * dt, 2.4 * dt)
      cat.travel = Math.min(cat.end, cat.travel + cat.speed * dt)
      if (cat.travel >= cat.end - 1e-3) {
        cat.travel = cat.end
        cat.speed = 0
        if (cat.requested) {
          cat.act = 'stand'
          cat.left = 0.16
        } else if (cat.approaching) startLeap(cat)
        else pause(cat, ['look', 'sniff', 'stretch', 'sit', 'groom', 'loaf'])
      }
    } else if ((cat.left -= dt) <= 0) {
      if (cat.pose.lower < -0.012 || Math.abs(cat.pose.pitch) > 0.05) {
        cat.act = 'stand'
        cat.left = 0.55
      } else if (cat.roam) {
        cat.roam = false
        if (!planWalk(cat)) pause(cat, ['look'])
      } else if (!home.perch || cat.perched) {
        if (!startLeap(cat)) cat.roam = true
      } else {
        const here = trailPose(cat, cat.travel)
        const [x, z] = home.perch.from
        if (Math.hypot(here.x - x, here.z - z) < 0.02) startLeap(cat)
        else if (!planWalk(cat, home.perch.from)) {
          cat.requested = false
          cat.roam = true
        }
      }
    }
    const moving = clamp(cat.speed / (0.35 * cat.pace), 0, 1)
    cat.move += (moving - cat.move) * (1 - Math.exp(-9 * dt))
  }
  // Targets for the current action. Offsets are in the unscaled rig, in metres and radians.
  function targets(cat, t, dt) {
    const { act, phase, side } = cat,
      goal = { ...rest },
      paws = still.map((p) => [...p])
    goal.headY = 0.22 * sin(0.37 * t + phase)
    if (act === 'walk' || act === 'trot') goal.headY = 0.1 * sin(0.9 * t + phase)
    if (cat.jump) {
      goal.headX = cat.act === 'pounce' ? 0.18 : cat.perched ? 0.32 : -0.23
      goal.headY = 0
      goal.swish = 0.28
      goal.up = -0.72
    }
    if (act === 'look') {
      // Glance at something new every second or two.
      if ((cat.glance -= dt) <= 0) {
        cat.glance = 0.9 + 1.6 * cat.rand()
        cat.gaze = [(cat.rand() - 0.5) * 1.9, -0.18 + 0.3 * cat.rand()]
      }
      goal.headY = cat.gaze[0]
      goal.headX = cat.gaze[1]
      goal.swish = 0.5
    }
    if (act === 'sniff') {
      goal.pitch = 0.1
      goal.headX = 0.5 + 0.035 * sin(15 * t)
      goal.headY = 0.12 * sin(0.8 * t + phase)
      goal.swish = 0.6
      goal.up = 0.6
    }
    if (act === 'sit' || act === 'groom') {
      // Rump down and chest up, but only as far as the body mesh can tilt without stretching.
      goal.lower = -0.07
      goal.pitch = -0.3
      goal.hind = 1
      goal.wrap = side
      goal.drop = 1
      goal.swish = 0.25
      paws[0][2] = paws[2][2] = 0.05
    }
    if (act === 'groom') {
      const lick = sin(7.5 * t)
      goal.headX = 0.42 + 0.07 * lick
      goal.headY = 0.3 * side
      goal.headZ = 0.22 * side
      goal.eyes = 0.45
      paws[side > 0 ? 3 : 1] = [-0.02 * side, 0.1 + 0.02 * lick, 0.035]
    }
    if (act === 'loaf') {
      goal.lower = -0.09
      goal.hind = goal.fore = 1
      goal.headX = 0.12
      goal.headY = 0.15 * sin(0.21 * t + phase)
      goal.wrap = side
      goal.drop = 1
      goal.swish = 0.15
      goal.eyes = 0.3
      paws[1][2] = paws[3][2] = -0.04
    }
    if (act === 'stretch') {
      // A play bow: chest down, paws reaching forward, tail held high.
      const bow = sin((pi * clamp(lasting.stretch[0] - cat.left, 0, lasting.stretch[0])) / lasting.stretch[0])
      goal.pitch = 0.32 * bow
      goal.lower = -0.02 * bow
      goal.fore = 0.7 * bow
      goal.headX = -0.2 * bow
      goal.up = bow
      goal.swish = 0.4
      paws[1][2] = paws[3][2] = 0.09 * bow
    }
    if (act === 'stand') goal.swish = 0.8
    return { goal, paws }
  }
  function ease(cat, t, dt) {
    const { goal, paws } = targets(cat, t, dt)
    const k = 1 - Math.exp(-4 * dt)
    for (const key in goal) cat.pose[key] += (goal[key] - cat.pose[key]) * k
    for (let j = 0; j < 4; j++) for (let a = 0; a < 3; a++) cat.paws[j][a] += (paws[j][a] - cat.paws[j][a]) * k
  }
  // Away from the stride, each paw settles under its shoulder or hip plus the action's offset.
  function settle(cat, leg, j) {
    const w = 1 - cat.move,
      [ox, oy, oz] = cat.paws[j]
    leg.fold = w * (leg.end < 0 ? cat.pose.hind : cat.pose.fore)
    if (w <= 0) return
    const p = leg.paw.position
    p.x = lerp(p.x, leg.side * 0.06 + ox, w)
    p.y = lerp(p.y, 0.025 + Math.max(0, oy), w)
    p.z = lerp(p.z, leg.end * 0.152 + oz, w)
    leg.paw.rotation.x *= 1 - w
    leg.paw.rotation.y *= 1 - w
    leg.ca = cos(leg.paw.rotation.y) - 1
    leg.sa = sin(leg.paw.rotation.y)
    leg.curl = sin(leg.paw.rotation.x)
    leg.lift = lerp(leg.lift, clamp(oy / 0.08, 0, 1), w)
  }

  // The tail has its own deformable mesh. Store its topology
  // and colour once. Update just the ring centres, radii and normals for visible cats.
  const tailRings = 41,
    sides = 14
  function skinFor(cat) {
    const { coat, bib, tabby, i } = cat
    const idx = [],
      colors = [],
      base = new T.Color(coat),
      sock = new T.Color(bib)
    const band = base.clone().multiply(new T.Color(tabby && i !== 7 ? 0xc89a98 : 0x9a9fab))
    const append = (c) => {
      for (let j = 0; j < sides; j++) colors.push(c.r, c.g, c.b)
    }

    connect(idx, colors.length / 3, tailRings, sides)
    for (let k = 0; k < tailRings; k++) {
      const stripe = tabby
        ? 0.5 + 0.5 * cos(k * 0.88)
        : i === 0 && (Math.abs(k - 25) <= 1 || Math.abs(k - 31) <= 1)
          ? 1
          : 0
      append(
        base
          .clone()
          .lerp(i === 0 ? new T.Color(0x657489) : band, smoothstep(stripe, 0.3, 0.75))
          .lerp(sock, smoothstep(k, 34, 36)),
      )
    }
    const g = new T.BufferGeometry()
    g.setIndex(idx)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    for (let name of ['position', 'normal'])
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(colors.length), 3).setUsage(T.DynamicDrawUsage))
    const skin = new T.Mesh(g, colored)
    skin.frustumCulled = false
    scene.add(skin)
    return skin
  }
  const circle = Array.from({ length: sides }, (_, i) => [cos((i * 2 * pi) / sides), sin((i * 2 * pi) / sides)])
  function flex(cat, t) {
    const { skin, phase, body, travel, stride } = cat
    const geo = skin.geometry,
      attr = geo.attributes.position
    let n = 0

    // Integrate a fixed arc length along the spine extension and round off the tip.
    // The root follows the rump: the body mesh drops its rear by z times the pitch.
    const pitch = body.rotation.x
    let x = body.position.x,
      y = body.position.y + 0.047 + 0.211 * pitch,
      z = -0.211
    const rhythm = (2 * pi * travel) / stride,
      { swish, wrap: around, drop, up } = cat.pose
    for (let k = 0; k < tailRings; k++) {
      const f = Math.min(1, k / 37),
        sway =
          swish * (0.36 * sin(1.93 * t + phase - 2.5 * f) + 0.065 * cat.move * sin(rhythm - 2.7 * f)) +
          around * 1.5 * f * f
      // A seated tail runs back along the ground and curls round the paws; a raised one stands up.
      const bend =
        lerp(
          -1.06 + 1.65 * f + 0.94 * f ** 4 + 0.27 * swish * sin(t * 1.65 + phase) * f,
          -2.5 + 3 * Math.min(f, 0.31),
          drop,
        ) +
        up * 0.75 * (1 - f) +
        pitch * (1 - f)
      const ax = sin(sway),
        ay = cos(sway) * cos(bend),
        az = cos(sway) * sin(bend)
      const length = k < 38 ? 0.0104 : 0.006
      x += ax * length
      y += ay * length
      z += az * length
      const radius =
        (0.026 - 0.007 * f + (cat.i === 6 ? 0.012 : 0)) * (k > 37 ? Math.sqrt(1 - ((k - 37) / 3) ** 2) : 1)
      for (const [u, h] of circle) {
        attr.setXYZ(
          n++,
          x + radius * u * cos(sway),
          y + radius * (h * sin(bend) - u * ax * cos(bend)),
          z + radius * (-h * cos(bend) - u * ax * sin(bend)),
        )
      }
    }
    attr.needsUpdate = true
    relight(geo)
  }
  const shadeMap = new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })
  const contact = new T.InstancedMesh(
    new T.PlaneGeometry(0.158, 0.201).rotateX(-pi / 2),
    shadeMap,
    coats.length * 4,
  )
  contact.frustumCulled = false
  scene.add(contact)
  for (const [i, coat] of coats.entries()) {
    const tabby = [4, 7, 14].includes(i),
      marked = tabby || i === 10,
      bib = marked ? 0xfff1dc : coat
    const root = new T.Group(),
      body = joint(root, 0, 0.239, 0),
      head = joint(body, 0, 0.108, 0.226)
    const size = i === 0 ? 1 : [0.93, 0.8, 1, 0.92, 1.09][i % 5]
    root.scale.setScalar(size)

    const legs = []
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const paw = joint(root)

        // Lateral-sequence four-beat walk, hind paw first on each side.
        legs.push({ side, end, paw, beat: (side > 0 ? 0.5 : 0) + (end > 0 ? -0.205 : 0) })
      }
    const shade = new T.Mesh(new T.PlaneGeometry(0.49 * size, 0.84 * size), shadeMap.clone())
    shade.rotation.x = -pi / 2
    scene.add(shade)
    const home = residents[i], R = mulberry(0x9e3779b9 * (i + 1))
    const [w, e, n, s] = home.bounds
    const [x, z] = home.perch ? home.perch.from : [lerp(w, e, R()), lerp(n, s, R())]
    const yaw = home.perch ? Math.atan2(home.perch.to[0] - x, home.perch.to[1] - z) : R() * 2 * pi
    const cat = {
      i,
      root,
      body,
      head,
      coat,
      bib,
      tabby,
      legs,
      size,
      shade,
      phase: 2.343 * i,
      rand: R,
      home,
      pace0: 0.59 + 0.23 * rnd(),
      side: R() > 0.5 ? 1 : -1,
      trail: [{ x, z, yaw, d: 0 }],
      yaw,
      travel: 0,
      end: 0,
      speed: 0,
      pace: 0.4,
      move: 0,
      act: 'stand',
      left: i === 0 ? 0.8 : R() * 2.4,
      roam: i % 3 === 1,
      perched: false,
      glance: 0,
      gaze: [0, 0],
      pose: { ...rest },
      paws: still.map((q) => [...q]),
      stride: 0.301 * size,
      ...face(head, i, coat, marked, tabby),
    }
    cat.skin = skinFor(cat)
    cat.far = bodyMesh(cat, far)
    cats.push(cat)
  }
  for (const batch of batches.values()) {
    const { g, mat, parts } = batch
    const mesh = new T.InstancedMesh(g, mat, parts.length)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.setColorAt(0, parts[0].c)
    scene.add(mesh)
    batch.mesh = mesh
    if(g===skull){
      const distant=new T.InstancedMesh(distantSkull,mat,parts.length)
      distant.instanceMatrix.setUsage(T.DynamicDrawUsage)
      distant.frustumCulled=false
      distant.setColorAt(0,parts[0].c)
      scene.add(distant)
      batch.distant=distant
    }
  }
  let time = 0, then = 0
  function animateCats(t) {
    const dt = clamp(t - then, 0, 0.1)
    then = time = t
    for (const cat of cats) {
      think(cat, dt)
      ease(cat, t, dt)
      const point = cat.jump ? sampleLeap(cat.jump, cat.elapsed) : trailPose(cat, cat.travel)
      const turn = wrap(point.yaw - cat.yaw)
      cat.yaw += clamp(turn, -5 * dt, 5 * dt)
      cat.turn = smoothstep(Math.abs(turn), 0.08, 0.55) * (1 - cat.move)
      poseRig(cat, point, t)
    }
  }
  function poseRig(cat, point, t) {
    const { root, body, head, legs, eyes, ears, shade, phase, size, i } = cat
    const P = cat.pose, move = cat.move
    const { x, z, y = floorY(x, z), support = y, u = 0, crouch = 0, land = 0 } = point
    const air = sin(pi * u), gather = crouch + land
    const gait = (2 * pi * cat.travel) / cat.stride
    root.position.set(x, y, z)
    root.rotation.y = cat.yaw
    shade.position.set(x, support + 0.0025, z)
    shade.rotation.z = cat.yaw
    shade.material.opacity = 0.76 / (1 + 5 * (y - support))
    shade.scale.setScalar(1 + 0.4 * (y - support))
    body.position.x = 0.006 * sin(gait - 0.4) * move
    body.position.y = 0.239 + P.lower + 0.006 * cos(2 * gait + 0.35) * move + 0.0018 * sin(t * 3 + phase)
      - 0.078 * gather + 0.025 * air
    body.rotation.z = 0.026 * sin(gait + 0.5) * move
    body.rotation.x = 0.018 * sin(gait * 2) * move + P.pitch - 0.29 * sin(2 * pi * u) + 0.13 * land - 0.07 * crouch
    for (const [j, leg] of legs.entries()) {
      step(cat, leg)
      settle(cat, leg, j)
      if (cat.turn) {
        const lift = cat.turn * Math.max(0, sin(t * 26) * leg.side * leg.end)
        leg.paw.position.y += lift * 0.04
        leg.lift += lift
      }
      if (cat.jump) {
        // Forepaws reach for the landing as tucked hind paws swing under the hips.
        const front = leg.end > 0
        leg.fold = 0.8 * gather
        leg.paw.position.y += air * (front ? 0.085 - 0.05 * u : 0.045 + 0.06 * u)
        leg.paw.position.z += air * (front ? 0.097 : -0.124 + 0.19 * u)
        leg.curl = (front ? -0.35 : 0.52) * air
        leg.lift = air
      }
    }
    const ahead = wrap(trailPose(cat, cat.travel + 0.15 * size).yaw - cat.yaw) * move
    head.rotation.y = 0.65 * ahead + P.headY
    head.rotation.x = P.headX + 0.049 * sin(1.6 * t + phase) * (0.4 + 0.6 * move) - body.rotation.x * 0.72
    head.rotation.z = 0.044 * cos(1.86 * t + phase) + P.headZ - body.rotation.z * 0.6
    const blink = Math.max(0, cos(t * (1.27 + 0.03 * (i % 6)) + phase)) ** 220
    for (const eye of eyes) eye.scale.y = Math.min(P.eyes, 1 - 0.96 * blink)
    for (const { ear, s } of ears) {
      const twitch = Math.max(0, sin(t * 1.62 + phase + s)) ** 66
      ear.rotation.z = -s * (0.042 + 0.18 * twitch)
      ear.rotation.y = s * (0.27 + 0.25 * twitch)
      ear.rotation.x = -0.087 + 0.06 * sin(t * 1.9 + phase + s) + 0.35 * air
    }
  }
  // The gallery samples a clip at an absolute time. Scrubbing in either
  // direction poses the same joints without advancing the world simulation.
  function previewCat(index, act, t) {
    const cat = cats[index], { size } = cat
    time = t
    cat.preview = true
    cat.act = act
    cat.jump = null
    cat.move = 0
    cat.travel = 0
    cat.yaw = 0
    cat.left = lasting.stretch[0] * (1 - t / 4)
    cat.glance = 1
    cat.gaze = [0.85 * sin(pi * t / 2), -0.1 + 0.13 * cos(pi * t)]
    let point = { x: 0, y: 0, z: 0, yaw: 0, d: 0 }
    cat.trail = [point]
    if (act === 'walk' || act === 'trot') {
      cat.move = 1
      cat.stride = (act === 'trot' ? 0.46 : 0.34) * size
      cat.travel = t * cat.stride * (act === 'trot' ? 2.75 : 1.75)
      // Scroll the footprints under the rig, keeping the body on the turntable.
      cat.trail = [-1, 1].map(z => ({ x: 0, z, yaw: 0, d: cat.travel + z }))
    } else if (act === 'jump' || act === 'pounce') {
      const up = act === 'jump', back = t >= 2, local = t % 2
      const a = { x: up ? -1.26 : -0.56, y: 0, z: 0 }
      const b = { x: up ? 0.39 : 0.56, y: up ? 0.468 : 0, z: 0 }
      cat.jump = leap(back ? b : a, back ? a : b, up ? 0.58 : 0.24)
      cat.elapsed = local
      point = sampleLeap(cat.jump, local)
      cat.yaw = point.yaw * (1 - 2 * smoothstep(local, cat.jump.duration, 2))
    }
    const { goal, paws } = targets(cat, t, 0)
    // Include settling and getting up so even a held pose has a readable loop.
    const weight = cat.jump ? 1 : smoothstep(Math.min(t, 4 - t), 0, 0.48)
    for (const key in goal) cat.pose[key] = lerp(rest[key], goal[key], weight)
    cat.paws = paws.map(p => p.map(v => v * weight))
    poseRig(cat, point, t)
    syncHerd(index)
  }

  // Two instanced, hinged wings for each butterfly. It escapes just as
  // the forepaws arrive and disappears above the cat's line of sight.
  const wing = new T.BufferGeometry()
  wing.setAttribute('position', new T.Float32BufferAttribute([
    0,0,0, 0.049,0,0.027, 0.043,0,-0.007, 0.032,0,-0.033, 0.009,0,-0.022,
  ], 3))
  wing.setIndex([0,1,2, 0,2,3, 0,3,4])
  wing.setAttribute('color', new T.Float32BufferAttribute([
    0.02,0.09,0.2, 0.02,0.2,0.5, 0.09,0.95,1, 0.04,0.31,0.79, 0.01,0.16,0.38,
  ], 3))
  const butterflies = new T.InstancedMesh(wing, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), cats.length * 2)
  butterflies.frustumCulled = false
  scene.add(butterflies)
  function flutter(cat) {
    const { to, flight } = cat.jump
    const away = smoothstep(cat.elapsed, 0.32, flight + 0.55)
    const scale = smoothstep(cat.elapsed, 0, 0.14) * (1 - smoothstep(away, 0.65, 1))
    pad.position.set(to.x + 0.07 * sin(time * 8), to.y + 0.14 + away * 0.66 + 0.05 * cos(time * 15), to.z)
    for (const side of [-1, 1]) {
      pad.scale.set(side * scale, scale, scale)
      pad.rotation.set(0, time * 2, side * (0.53 + 0.84 * sin(time * 42)))
      pad.updateMatrix()
      butterflies.setMatrixAt(butterflies.count++, pad.matrix)
    }
    pad.rotation.set(0, 0, 0)
  }
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    bounds = new T.Sphere(new V(), 0.73)
  const pad = new T.Object3D()
  function finishBatch(mesh){
    mesh.visible=mesh.count>0
    if(mesh.visible) mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true
  }
  // Refresh a pose as often as its movement can be seen. The cat itself still
  // travels every frame. At 30 m a whole cat is about 15 pixels tall.
  let frame = 0
  const poseInterval = metres => metres < 10 ? 1 : metres < 20 ? 2 : metres < 40 ? 4 : metres < 80 ? 10 : 30
  function syncHerd(only) {
    frame++
    butterflies.count = 0
    if (only === undefined) {
      cam.updateMatrixWorld()
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    }
    let pads = 0
    for (const cat of cats) {
      const { root, skin, shade, legs, size } = cat
      bounds.center.copy(root.position)
      bounds.center.y += 0.24
      cat.distant = only === undefined && cam.position.distanceToSquared(bounds.center) > 85
      cat.visible = shade.visible = skin.visible = only === undefined ? frustum.intersectsSphere(bounds) : only === cat.i
      const close = cat.visible && (only !== undefined || cam.position.distanceToSquared(bounds.center) < 13)
      if (close && !cat.detailed) cat.detailed = bodyMesh(cat, detailed)
      if (cat.detailed) cat.detailed.visible = close
      cat.far.visible = cat.visible && !close
      if (!cat.visible) { cat.posed = null; continue }
      if (cat.act === 'pounce') flutter(cat)
      const mesh = close ? cat.detailed : cat.far
      follow(mesh, root)
      follow(skin, root)
      root.updateMatrixWorld()
      const interval = only === undefined ? poseInterval(cam.position.distanceTo(bounds.center)) : 1
      // Stagger distant cats, but never show a stale skin on entry or a swap.
      if (cat.posed !== mesh || frame - cat.posedAt >= interval) {
        const late = cat.posed === mesh && interval > 1 && (frame + cat.i) % interval && frame - cat.posedAt < 2 * interval
        if (!late) {
          deform(cat, mesh)
          flex(cat, time)
          cat.posed = mesh
          cat.posedAt = frame
        }
      }
      if (!cat.distant && !cat.jump)
        for (const leg of legs) {
          pad.position.setFromMatrixPosition(leg.paw.matrixWorld)
          pad.position.y = (cat.perched || only !== undefined ? root.position.y : floorY(pad.position.x, pad.position.z)) + 0.002
          pad.rotation.y = root.rotation.y + leg.paw.rotation.y
          pad.scale.setScalar(size * (1 - 0.62 * leg.lift))
          pad.updateMatrix()
          contact.setMatrixAt(pads++, pad.matrix)
        }
    }
    butterflies.instanceMatrix.needsUpdate = butterflies.count > 0
    contact.count = pads
    contact.instanceMatrix.needsUpdate = true
    for (const { mesh, parts, distant } of batches.values()) {
      mesh.count=0
      if(distant) distant.count=0
      for (const { o, c, id, near } of parts) {
        if (!cats[id].visible || (near && cats[id].distant)) continue
        const target=distant && cats[id].distant ? distant : mesh
        target.setMatrixAt(target.count, o.matrixWorld)
        target.setColorAt(target.count++, c)
      }
      finishBatch(mesh)
      if(distant) finishBatch(distant)
    }
  }
  return { cats, animateCats, syncHerd, previewCat, cueJump }
}
