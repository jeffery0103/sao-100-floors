// Clumped grass and drifts of wild flowers, after the Floor 041 meadow. The whole
// field is planted once in blocks. Each block draws fewer, wider clumps with distance.
import * as T from 'three'
import { blow } from './wind.js'
import { meadowTone, noise } from '../land.js?v=2'

const { sin, cos, abs, min, ceil, floor, PI } = Math
const smooth = T.MathUtils.smoothstep
const block = 22, near = 9, reach = 118
// Share of the clumps still standing at a distance. The shader uses the same curve.
const share = d => 1 - .90 * smooth(d, 7, 58)
const shareGLSL = 'float share(float d){return 1.-.90*smoothstep(7.,58.,d);}'

function geometry(position, normal) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  return g
}
// Blades fan out from one crown, a metre tall. Far clumps keep one face per blade.
function clump(count, fine, spread, wide, foot = .13) {
  const position = [], normal = []
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + .3, h = .66 + .34 * sin(i * 5.7) ** 2, lean = spread * (.45 + .55 * sin(i * 3.1) ** 2)
    const root = foot * Math.sqrt((i + .5) / count), dx = cos(a), dz = sin(a)
    // Each blade leans its own way, so neighbours cross instead of forming a rosette.
    const b = a + 2.6 * sin(i * 9.1), ex = cos(b), ez = sin(b)
    const at = (t, s) => {
      const out = lean * t * t, w = wide * s
      return [dx * root + ex * out - ez * w, h * t * (1 - .16 * t * t), dz * root + ez * out + ex * w]
    }
    const p = at(0, .8), q = at(0, -.8), tip = at(1, 0)
    const r = at(.5, 1), s = at(.5, -1)
    for (const v of fine ? [p, q, r, r, q, s, r, s, tip] : [p, q, tip]) {
      position.push(...v); normal.push(.3 * dx, 1, .3 * dz)
    }
  }
  return geometry(position, normal)
}
// Three stems with open heads.
function flower() {
  const position = [], normal = []
  const add = (...points) => { for (const p of points) { position.push(...p); normal.push(0, 1, 0) } }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2, x = .13 * cos(a), z = .13 * sin(a), h = .74 + .26 * sin(i * 2.6 + 1), X = x * 1.4, Z = z * 1.4
    add([x - .008, 0, z], [x + .008, 0, z], [X, h, Z])
    for (let k = 0; k < 5; k++) {
      const p = k * 2 * PI / 5 + i, q = p + 1.05, r = .062
      add([X, h, Z], [X + r * cos(q), h + .05, Z + r * sin(q)], [X + r * cos(p), h + .05, Z + r * sin(p)])
    }
  }
  return geometry(position, normal)
}

function material(kind, snow, player) {
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide })
  mat.customProgramCacheKey = () => `meadow-${kind}-${snow}`
  mat.onBeforeCompile = shader => {
    shader.uniforms.walker = player
    shader.vertexShader = `
      attribute vec4 site, form;
      attribute vec3 hue;
      uniform vec3 walker;
      varying float blade;
      varying vec3 bladeHue;
      varying vec2 bladeAt;
      ${shareGLSL}
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float ca=cos(form.x), sa=sin(form.x);
        mat2 spin=mat2(ca,sa,-sa,ca);
        vec3 objectNormal=normal;
        objectNormal.xz=spin*objectNormal.xz;
        // Growth on a bank takes the light of the bank.
        objectNormal.xz-=form.zw;`)
      .replace('#include <begin_vertex>', `
        float far=distance(site.xyz,cameraPosition);
        float stand=1.-smoothstep(.82,1.,site.w/share(far));
        stand*=1.-smoothstep(${(reach - 30).toFixed(1)},${reach.toFixed(1)},far);
        blade=position.y;
        bladeHue=hue;
        bladeAt=site.xz;
        // Wider clumps make up for the ones that have gone.
        float broad=stand*${kind === 'flower' ? 'form.y*(1.+.022*max(0.,far-14.))' : '(.7+.55*form.y)*(1.+.034*max(0.,far-8.))'};
        vec3 transformed=vec3(spin*position.xz*broad,0.).xzy;
        transformed.y=position.y*form.y*stand;
        transformed.y+=dot(transformed.xz,form.zw);
        float tall=position.y*position.y*form.y;
        transformed.xz+=windWay*gustAt(site.xz)*tall*${snow ? '.10' : '.30'};
        vec2 aside=site.xz-walker.xz;
        float gap=length(aside), press=(1.-smoothstep(.25,1.5,gap))*step(abs(walker.y-site.y),1.5);
        transformed.xz+=aside/max(gap,.01)*press*tall*.9;
        transformed.y*=1.-.55*press;
        transformed+=site.xyz;`)
    blow(shader)
    shader.fragmentShader = `
      varying float blade;
      varying vec3 bladeHue;
      varying vec2 bladeAt;
      ${meadowTone}
    ` + shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <color_fragment>', kind === 'flower'
        ? 'diffuseColor.rgb=mix(vec3(.05,.10,.02),bladeHue,smoothstep(.40,.46,blade));'
        : snow
          // Straw standing out of the snow, with rime on the tips.
          ? `diffuseColor.rgb=mix(vec3(.20,.135,.075),vec3(.50,.37,.20),smoothstep(0.,.7,blade))*bladeHue;
             diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.78,.83),.55*smoothstep(.62,1.,blade)+.5*(1.-smoothstep(0.,.14,blade)));`
          : `vec3 ground=meadowTone(bladeAt);
             diffuseColor.rgb=ground*bladeHue*mix(vec3(.55,.60,.50),vec3(2.15,1.98,1.45),smoothstep(0.,.95,blade));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse*=1.+1.1*blade;
        #if NUM_DIR_LIGHTS > 0
          float back=pow(max(0.,-dot(geometryViewDir,directLight.direction)),3.);
          // Upright blades catch a low sun that only grazes the ground.
          float side=1.-abs(dot(normal,directLight.direction));
          reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(diffuseColor.rgb)*vec3(1.05,1.05,.62)*blade*(back*.9+side*side*1.4);
        #endif`)
  }
  return mat
}

// `room(x,z)` is the height allowed at a place: 0 keeps it bare, 1 is open meadow.
export function plantMeadow({ scene, snow, player, height, room, area: [left, right, front, rear] }) {
  let seed = 90210
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const petals = [[.93, .90, .80], [.95, .66, .07], [.40, .42, .88], [.86, .34, .50]]
  const bins = new Map()
  const put = (kind, x, z, size, hue) => {
    const key = floor((x - left) / block) + ',' + floor((z - front) / block)
    if (!bins.has(key)) bins.set(key, { grass: [], flower: [] })
    const y = height(x, z), dx = (height(x + .4, z) - y) * 2.5, dz = (height(x, z + .4) - y) * 2.5
    bins.get(key)[kind].push({ rank: random(), site: [x, y - .03, z], form: [random() * 2 * PI, size, dx, dz], hue })
  }
  const step = snow ? .62 : .42
  for (let gx = left; gx < right; gx += step) for (let gz = front; gz < rear; gz += step) {
    const x = gx + random() * step, z = gz + random() * step, roll = random(), wild = room(x, z)
    if (wild <= 0) continue
    // Tall stands and short turf alternate over ten metres or so.
    const stand = noise(x * .085 + 31, z * .085 + 7), fine = noise(x * .42, z * .42 + 50)
    if (snow) {
      const tuft = smooth(stand * .62 + fine * .38, .52, .74)
      if (roll > tuft * .8) continue
      const v = .8 + .4 * random()
      put('grass', x, z, (.20 + .34 * tuft * random() + .08 * random()) * wild, [v, v, v])
      continue
    }
    if (roll > .88 + .4 * fine) continue
    const v = .86 + .28 * random(), dry = random() < .06 + .12 * smooth(stand, .6, .85) ? 1 : 0
    put('grass', x, z, (.17 + .16 * random() + .42 * smooth(stand, .42, .78) * (.45 + .55 * random())) * wild,
      dry ? [v * 1.75, v * 1.25, v * .9] : [v, v, v * (.85 + .3 * random())])
    // One kind of flower to a drift, with a few strays.
    const drift = noise(x * .11 + 80, z * .11 + 13)
    if (wild > .5 && random() < .62 * smooth(drift, .56, .76) + .012) {
      const kind = floor(noise(x * .035 + 9, z * .035 + 60) * 7.99 + (random() < .15 ? 1 : 0)) % petals.length
      put('flower', x + .1, z, (.36 + .24 * random()), petals[kind])
    }
  }

  const shapes = { grass: snow ? [clump(9, true, .4, .013), clump(7, false, .4, .022)]
    : [clump(10, true, .42, .0145, .34), clump(7, false, .42, .029, .34)], flower: [flower()] }
  const mats = { grass: material('grass', snow, player), flower: material('flower', snow, player) }
  const blocks = []
  for (const bin of bins.values()) for (const kind of ['grass', 'flower']) {
    const plants = bin[kind].sort((a, b) => a.rank - b.rank), n = plants.length
    if (!n) continue
    const site = new Float32Array(n * 4), form = new Float32Array(n * 4), hue = new Float32Array(n * 3), box = new T.Box3()
    plants.forEach((p, i) => {
      // An even rank inside the block, so the count below is exact.
      site.set([...p.site, (i + 1) / n], i * 4); form.set(p.form, i * 4); hue.set(p.hue, i * 3)
      box.expandByPoint(new T.Vector3(...p.site))
    })
    box.expandByScalar(1)
    const shared = { site: new T.InstancedBufferAttribute(site, 4), form: new T.InstancedBufferAttribute(form, 4), hue: new T.InstancedBufferAttribute(hue, 3) }
    const levels = shapes[kind].map(shape => {
      const g = new T.InstancedBufferGeometry()
      Object.assign(g.attributes, shape.attributes, shared)
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new T.Sphere())
      return g
    })
    const mesh = new T.Mesh(levels[0], mats[kind])
    mesh.name = 'Meadow ' + kind
    mesh.receiveShadow = true
    scene.add(mesh)
    blocks.push({ mesh, levels, box, n, limit: kind === 'flower' ? 34 : reach })
  }
  return {
    blocks,
    update({ position }) {
      const { x, y, z } = position
      // Inside the walls only the strip beyond the gate can be seen.
      const walled = y < 9 && z < 24 && abs(x) < 30
      for (const { mesh, levels, box, n, limit } of blocks) {
        const d = box.distanceToPoint(position)
        mesh.visible = d < limit && (!walled || box.max.z > 27 && box.min.x < 13 && box.max.x > -13)
        if (!mesh.visible) continue
        mesh.geometry = levels[d < near ? 0 : levels.length - 1]
        mesh.geometry.instanceCount = min(n, ceil(n * share(d)))
      }
    }
  }
}
