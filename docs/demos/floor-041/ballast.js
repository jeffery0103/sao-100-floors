import * as T from './three.module.min.js'
import { railAt, railLength, bridge, crossings } from './rail.js'

// A bed of crushed stone under the sleepers. It follows the grade of the rails,
// and its ragged edges dip below the grass on both sides.
export function layBallast({scene, elevation, noise, cityLight, twilight}) {
  const position = [], index = [], span = [-1.75, -1.3, -.65, 0, .65, 1.3, 1.75]
  const open = s => (s < bridge[0] - .4 || s > bridge[1] + .4) && !crossings.some(([at, half]) => Math.abs(s - at) < half - .1)
  let last = false
  for (let s = .2; s < railLength - .2; s += .8) {
    const here = open(s)
    if (here) {
      const {x, y, z, dx, dz} = railAt(s)
      span.forEach((d, i) => {
        const ragged = Math.abs(d) > 1.5 ? .22 * Math.sin(s * 1.9 + d) + .16 * Math.sin(s * 4.7) : 0
        const q = d + Math.sign(d) * ragged, X = x - dz * q, Z = z + dx * q
        position.push(X, Math.abs(d) < 1.5 ? y + .078 : Math.min(y, elevation(X, Z) - .09), Z)
      })
      const k = position.length / 3 - 2 * span.length
      if (last) for (let i = 0; i < span.length - 1; i++) {
        const a = k + i, b = a + span.length
        index.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
    last = here
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const material = new T.MeshLambertMaterial({side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2})
  material.onBeforeCompile = shader => {
    shader.uniforms.ballastGrit = {value: noise}
    shader.vertexShader = 'varying vec3 ballastPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ballastPoint=position;')
    shader.fragmentShader = `varying vec3 ballastPoint;uniform sampler2D ballastGrit;
      vec2 pebble(vec2 p) { vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Every stone is the cell around a scattered point.
      vec2 bed=ballastPoint.xz*10.5, cell=floor(bed), inside=fract(bed);
      float first=9., second=9., tone=0.;
      for(int i=-1;i<2;i++) for(int j=-1;j<2;j++) {
        vec2 o=vec2(float(i),float(j)), h=pebble(cell+o);
        float d=length(o+.15+.7*h-inside);
        if(d<first) { second=first; first=d; tone=h.x; } else second=min(second,d);
      }
      float far=smoothstep(.25,.9,max(fwidth(bed.x),fwidth(bed.y)));
      vec3 wide=texture2D(ballastGrit,ballastPoint.xz*.06).rgb-.5;
      float stone=mix((.72+.5*tone)*smoothstep(.0,.16,second-first),.82,far);
      diffuseColor.rgb=mix(vec3(.40,.35,.285),vec3(.33,.30,.27),smoothstep(-.2,.2,wide.r))*(.42+.68*stone)*(1.+.3*wide.g);
    `)
    cityLight?.apply(shader, 'ballastPoint', twilight)
  }
  const mesh = new T.Mesh(g, material)
  mesh.receiveShadow = true
  mesh.name = 'Ballast'
  scene.add(mesh)
}
