import * as T from './three.module.min.js'

// The land beyond the planning square. One strip follows the west, north and
// east sides, turns through both corners, and falls from meadow to rock and sea.
const {sin, cos, PI, max, min, hypot} = Math
const clamp = t => min(1, max(0, t))
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }
const westEnd = 200, eastEnd = 59, spacing = 1.6

function perimeter() {
  const list = [], side = (x, z, u, v, nx, nz) => {
    const count = Math.round(hypot(u - x, v - z) / spacing)
    for (let i = 0; i <= count; i++) list.push([x + (u - x) * i / count, z + (v - z) * i / count, nx, nz])
  }
  const corner = (x, z, from) => { for (let i = 1; i < 14; i++) { const a = from + PI / 2 * i / 14; list.push([x, z, -cos(a), -sin(a)]) } }
  side(-240, westEnd, -240, -220, -1, 0)
  corner(-240, -220, 0)
  side(-240, -220, 240, -220, 0, -1)
  corner(240, -220, PI / 2)
  side(240, -220, 240, eastEnd, 1, 0)
  return list
}
// Smooth noise. Every ridge continues along the shore instead of ending in a spike.
const wave = (x, z, k) => .5 * sin(x * .071 + z * .053 + k) + .3 * sin(x * .19 - z * .13 + 2 * k) + .2 * sin(x * .37 + z * .41 - k)

export function headland({scene, elevation, noise, cityLight, twilight}) {
  const stations = perimeter(), rows = 34, position = [], index = []
  const at = ([x, z, nx, nz], t) => {
    const h = elevation(x, z), end = nx < -.5 ? westEnd : eastEnd
    const taper = nz < -.5 ? 1 : clamp((end - z) / 18)
    const reach = (20 + 7 * wave(x, z, 1) + 5 * wave(x * 2.3, z * 2.3, 4)) * (.35 + .65 * taper) * (taper ? 1 : 0)
    // The meadow rolls over the brow and then breaks into two rocky shelves.
    const out = reach * t, u = x + nx * out, v = z + nz * out
    const brow = smooth(t / .42) * (1.6 + 2.6 * wave(u, v, 2)) * smooth((1 - t) / .4)
    const shelf = .5 * smooth((t - .4) / .2) + .5 * smooth((t - .74) / .2)
    const early = .13 * min(1, 7 / max(1, h)), fall = early * smooth(t / .45) + (1 - early) * shelf
    // Upright buttresses and gullies, with a finer crust on top of them.
    const crag = 1 - 2 * Math.abs(wave(u * 2.6, v * 2.6, 5)) + .5 * wave(u * 7.3 + h, v * 7.3, 2)
    const face = smooth((t - .36) / .12) * min(1, h / 6), rough = .55 * crag * face
    const y = h + brow * min(1, h / 4) + (-2.2 - h) * fall + rough * (t < 1 ? 1 : 0)
    const push = face * (1.5 * crag + .9 * sin(y * 2.1 + 3 * wave(u, v, 6)) + 1.1 * wave((u + v) * 5, y * 4, 3))
    return [u + push * nx, y, v + push * nz]
  }
  for (const [i, station] of stations.entries()) for (let j = 0; j <= rows; j++) {
    position.push(...at(station, j / rows))
    if (!i || !j) continue
    const a = i * (rows + 1) + j, b = a - rows - 1
    index.push(b - 1, a - 1, a, b - 1, a, b)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  // Meet the lawn with the slope of the terrain itself, so no seam shows.
  const normal = g.attributes.normal
  for (const [i, [x, z]] of stations.entries()) {
    const n = new T.Vector3(elevation(x - 1, z) - elevation(x + 1, z), 2, elevation(x, z - 1) - elevation(x, z + 1)).normalize()
    normal.setXYZ(i * (rows + 1), n.x, n.y, n.z)
    if (normal.getY(i * (rows + 1) + 2) < 0) for (let j = 1; j <= rows; j++) {
      const k = i * (rows + 1) + j
      normal.setXYZ(k, -normal.getX(k), -normal.getY(k), -normal.getZ(k))
    }
  }
  const material = new T.MeshLambertMaterial({side: T.DoubleSide})
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {headNoise: {value: noise}, headDusk: twilight})
    shader.vertexShader = 'varying vec3 headPoint;varying float headLevel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n headPoint=position;headLevel=normal.y;')
    shader.fragmentShader = 'varying vec3 headPoint;varying float headLevel;uniform sampler2D headNoise;uniform float headDusk;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 ground=headPoint.xz;
        vec3 grain=texture2D(headNoise,ground*.064).rgb-.5, fine=texture2D(headNoise,ground*.3).rgb-.5;
        float broad=texture2D(headNoise,ground*.004).r-.5;
        vec3 grass=vec3(.176,.318,.086)*(1.+grain.g*.54+broad*.61+.4*fine.r);
        grass+=vec3(.06,.031,.002)*smoothstep(.08,.32,grain.g*.54+broad*.61);
        grass=mix(grass,.72*mix(grass,vec3(dot(grass,vec3(.213,.715,.072))),.28),1.-headDusk);
        // Beds of warm limestone, darker and wet towards the waterline.
        vec3 wall=texture2D(headNoise,vec2((ground.x+ground.y)*.05,headPoint.y*.16)).rgb-.5;
        float bed=.5+.5*sin(headPoint.y*2.6+wall.r*5.+grain.r*3.);
        vec3 chips=texture2D(headNoise,vec2((ground.x-ground.y)*.17,headPoint.y*.4)).rgb-.5;
        vec3 rock=mix(vec3(.30,.245,.19),vec3(.60,.52,.41),bed*.6+.4*smoothstep(-.2,.25,wall.r+chips.g))*(1.+wall.g*.7+chips.r*.7+fine.g*.4);
        rock*=1.-.5*smoothstep(.10,.03,abs(wall.b+.35*chips.b));
        rock*=mix(.5,1.,smoothstep(-1.1,1.2,headPoint.y+wall.b));
        float steep=1.-smoothstep(.55,.72,headLevel+.22*fine.b+.16*grain.r);
        steep=max(steep,1.-smoothstep(-.75,.1,headPoint.y+.7*wall.b));
        diffuseColor.rgb=mix(grass,rock,steep);
      `)
    // Half of the facet normal keeps broken rock crisp at every distance.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 facet=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      facet*=sign(dot(facet,normal));
      normal=normalize(mix(normal,facet,.6*steep));
    `)
    cityLight?.apply(shader, 'headPoint', twilight)
  }
  const mesh = new T.Mesh(g, material)
  mesh.receiveShadow = true
  mesh.name = 'Headland'
  scene.add(mesh)
  // How much of the meadow a point beyond the square still carries, and its
  // height. The first shelf breaks at t = .36, well past the last blade.
  function verge(x, z) {
    const west = x < -240, east = x > 240, north = z < -220
    if (west + east + north !== 1 || z > (west ? westEnd : north ? 0 : eastEnd) - 2) return null
    const station = north ? [x, -220, 0, -1] : [west ? -240 : 240, z, west ? -1 : 1, 0]
    const beyond = north ? -220 - z : Math.abs(x) - 240, probe = at(station, .1)
    const reach = 10 * (north ? -220 - probe[2] : Math.abs(probe[0]) - 240)
    if (!(beyond < .33 * reach)) return null
    return {share: 1 - smooth(beyond / (.33 * reach)), y: at(station, beyond / reach)[1]}
  }
  return {verge, stations, at}
}
