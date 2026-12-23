import * as T from './three.module.min.js'

// Small waves on the sand. A thin sheet follows the waterline, and each wave
// runs up the beach, breaks into lace and slides back. Along walls and rocks
// the sheet is narrow, and the water only laps at the stone.
const cell = .5, out = 7, up = 2.2, sea = -1.12, wall = 1.9

export function laySurf({scene, line, sandy, land, elevation, clock, noise, cityLight, twilight}) {
  if (!line.length) return
  const near = new Map(), key = (i, j) => i * 4096 + j
  for (const [x, z, u, v] of line) {
    const dx = u - x, dz = v - z, length = dx * dx + dz * dz || 1, r = sandy(x, z) ? out + 1 : wall + .6
    for (let i = Math.floor((Math.min(x, u) - r + 260) / cell); i <= (Math.max(x, u) + r + 260) / cell; i++)
      for (let j = Math.floor((Math.min(z, v) - r + 260) / cell); j <= (Math.max(z, v) + r + 260) / cell; j++) {
        const X = i * cell - 260, Z = j * cell - 260, t = Math.min(1, Math.max(0, ((X - x) * dx + (Z - z) * dz) / length))
        const px = x + t * dx, pz = z + t * dz, d = Math.hypot(X - px, Z - pz), k = key(i, j), old = near.get(k)
        if (!old || d < old.d) near.set(k, {i, j, X, Z, d, px, pz})
      }
  }
  const position = [], tide = [], index = [], order = new Map()
  for (const [k, at] of near) {
    const d = land(at.X, at.Z) ? -at.d : at.d
    const soft = sandy(at.px, at.pz)
    if (d > (soft ? out : wall + .5) || d < (soft ? -up : -.8)) continue
    order.set(k, tide.length / 2)
    position.push(at.X, d > .8 ? sea + .035 : sea + .035 + soft * Math.max(0, elevation(at.X, at.Z) - sea + .06), at.Z)
    tide.push(d, soft)
  }
  for (const {i, j} of near.values()) {
    const [a, b, c, d] = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => order.get(key(i + u, j + v)))
    if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) index.push(a, d, b, b, d, c)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, n) => n % 3 === 1 ? 1 : 0), 3))
  g.setAttribute('tide', new T.Float32BufferAttribute(tide, 2))
  g.setIndex(index)
  const mat = new T.MeshLambertMaterial({transparent: true, depthWrite: false})
  mat.onBeforeCompile = shader => {
    shader.uniforms.surfClock = clock
    shader.uniforms.grit = {value: noise}
    shader.uniforms.surfDusk = twilight
    shader.vertexShader = 'attribute vec2 tide;varying vec2 surf;varying vec3 surfPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n surf=tide; surfPoint=position;')
    shader.fragmentShader = 'float surfWhite;uniform float surfClock,surfDusk;uniform sampler2D grit;varying vec2 surf;varying vec3 surfPoint;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
        vec3 slow=texture2D(grit,surfPoint.xz*.021).rgb-.5, lace=texture2D(grit,surfPoint.xz*.17+vec2(.01,.006)*surfClock).rgb;
        vec3 fine=texture2D(grit,surfPoint.zx*.43-vec2(.012,.004)*surfClock).rgb;
        float web=smoothstep(.1,.0,abs(lace.r-.5))*.75+smoothstep(.09,.0,abs(fine.g-.5))*.5;
        float d=surf.x+slow.g*1.6, white=0., film=0.;
        for(int i=0;i<3;i++) {
          // Fast over deep water, slow on the sand, then back again.
          float t=fract(surfClock*.085+float(i)/3.+slow.r*.35), crest=6.4*pow(1.-min(1.,t/.72),1.35)-1.25;
          float back=smoothstep(.72,1.,t), front=crest+back*1.5, life=smoothstep(0.,.18,t)*(1.-smoothstep(.86,1.,t));
          float behind=d-front;
          float roll=smoothstep(-.05,.03,behind)*(1.-smoothstep(.1,.34+.25*t,behind))*(1.-.6*back);
          float trail=smoothstep(0.,.12,behind)*(1.-smoothstep(.3,2.1,behind))*web*smoothstep(.2,.6,t);
          white=max(white,(roll*(.55+.6*lace.g)+trail*.8)*life);
          film=max(film,smoothstep(0.,.15,behind)*(1.-smoothstep(.6,2.6,behind))*life);
        }
        // Pale water over the sand, without a hard edge.
        float shallow=(1.-smoothstep(-.1,5.5,surf.x+slow.b*2.))*step(-.4,surf.x);
        white=min(1.,white*1.15);
        float lap=.42+.26*sin(surfClock*.8+slow.r*31.)+.5*slow.g;
        float stony=max(1.-smoothstep(lap-.14,lap+.1,surf.x+(lace.g-.5)*.6),web*.9*(1.-smoothstep(.5,${wall.toFixed(1)},surf.x)));
        // Where rock turns to sand the sheet climbs the bank. Nothing laps up there.
        stony*=1.-smoothstep(0.,.04,surf.y)*(1.-smoothstep(-.35,-.05,surf.x));
        diffuseColor.rgb=mix(vec3(.30,.56,.50),vec3(.93,.97,.95),white);
        diffuseColor.a=max(max(shallow*.42,film*.3*step(surf.x,.2)),white*.92)*surf.y
          *(1.-smoothstep(${(out - 1.6).toFixed(1)},${(out - .1).toFixed(1)},surf.x))*smoothstep(${(-up + .05).toFixed(2)},${(-up + .6).toFixed(2)},surf.x);
        diffuseColor.a=max(diffuseColor.a,stony*.62*(1.-surf.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.94,.93),stony*(1.-surf.y));
        surfWhite=max(white*surf.y,stony*(1.-surf.y));
      `)
      // The sea takes no shadows, so foam in the shade must not turn black.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.20,.29,.31)*surfWhite*(1.-.8*surfDusk);')
    cityLight?.apply(shader, 'surfPoint', twilight)
  }
  const mesh = new T.Mesh(g, mat)
  mesh.receiveShadow = true
  mesh.renderOrder = 2
  scene.add(mesh)
}
