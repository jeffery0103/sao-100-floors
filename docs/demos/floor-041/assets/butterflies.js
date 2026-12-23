import * as T from '../three.module.min.js'
import { blow } from './wind.js'

// Butterflies keep to one patch of flowers each. They fly in loops with sudden
// turns, settle now and then with the wings closed, and leave the air at dusk.
export function butterflies({scene, patches, twilight}) {
  if (!patches.length) return
  const position = [], colour = [], side = []
  // Fore and hind wing of each side, hinged on the body along z.
  const outline = [[[0, .02], [.55, .62], [.86, .66], [.80, .22], [.42, -.02]], [[0, .02], [.42, -.02], [.62, -.26], [.44, -.62], [.16, -.52]]]
  for (const s of [-1, 1]) for (const wing of outline) for (let i = 1; i < wing.length - 1; i++) for (const k of [0, i, i + 1]) {
    const [x, z] = wing[k]
    position.push(s * x, 0, z)
    colour.push(k > 1 && k < 4 ? .32 : 1)
    side.push(s)
  }
  for (const [a, b, c] of [[[-.035, .3], [.035, .3], [0, -.36]]]) for (const [x, z] of [a, b, c]) { position.push(x, .01, z); colour.push(.12); side.push(0) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('ink', new T.Float32BufferAttribute(colour, 1))
  g.setAttribute('side', new T.Float32BufferAttribute(side, 1))
  const tints = [0xfff3d4, 0xf6b63c, 0x7fc4ee, 0xf07f4f, 0xf7e36b]
  const mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: {dusk: twilight},
    vertexShader: `attribute float ink,side;uniform float dusk;varying vec3 tint;varying float mark;
      vec3 path(float t,float k){
        return vec3(sin(t*.41+k*9.)*1.9+.55*sin(t*1.37+k*4.),.55+.42*sin(t*.73+k*6.)+.16*sin(t*3.1+k),cos(t*.34+k*7.)*1.9+.5*cos(t*1.61+k*3.));
      }
      void main(){
        float k=fract(instanceMatrix[3].x*.731+instanceMatrix[3].z*.377), t=windClock*(.8+.5*k)+k*80.;
        // Rest for part of each loop, then climb away again.
        float rest=smoothstep(.72,.80,sin(t*.23+k*5.))*smoothstep(.0,1.,sin(t*.23+k*5.));
        vec3 here=path(t,k), ahead=path(t+.08,k)-here;
        float yaw=atan(ahead.x,ahead.z), beat=mix(.25+1.05*sin(t*(17.+6.*k)),1.35+.12*sin(t*2.),rest);
        vec3 p=position;
        p=vec3(side*abs(p.x)*cos(beat)+(side==0.?p.x:0.),p.y+abs(p.x)*sin(beat)*abs(side),p.z);
        p*=(.085+.045*k)*smoothstep(.45,.05,dusk);
        p=vec3(p.x*cos(yaw)+p.z*sin(yaw),p.y,-p.x*sin(yaw)+p.z*cos(yaw));
        tint=instanceColor;mark=ink;
        gl_Position=projectionMatrix*viewMatrix*vec4(p+instanceMatrix[3].xyz+here+vec3(windWay.x,0.,windWay.y)*.3*gustAt(instanceMatrix[3].xz),1.);
      }`,
    fragmentShader: 'varying vec3 tint;varying float mark;void main(){gl_FragColor=vec4(tint*mix(.08,1.,mark)*.92,1.);}',
  }), patches.length)
  mesh.material.onBeforeCompile = blow
  const m = new T.Matrix4()
  patches.forEach(([x, y, z], i) => {
    mesh.setMatrixAt(i, m.makeTranslation(x, y, z))
    mesh.setColorAt(i, new T.Color(tints[i % tints.length]))
  })
  mesh.frustumCulled = false
  mesh.name = 'Butterflies'
  scene.add(mesh)
  return mesh
}
