import * as T from '../three.module.min.js'
import { blow, windClock } from './wind.js'

// Loose water and fire for places that already have a jet or a brazier. Every drop
// is thrown again when it lands, so nothing is stored per frame.
export function droplets(scene, jets, twilight, count = 26) {
  const g = new T.BufferGeometry(), origin = [], launch = [], seed = []
  // jet: start, sideways speed, upward speed, drop below the start, spread, size
  for (const [j, {from, out, up, fall, spread = .12, size = .05}] of jets.entries()) for (let i = 0; i < count; i++) {
    const k = (i * .61803 + j * .37) % 1, a = i * 2.39996
    origin.push(...from)
    launch.push(out[0] + Math.cos(a) * spread * k, up * (.88 + .2 * k), out[1] + Math.sin(a) * spread * k, fall)
    seed.push(i / count + .013 * k, size * (.6 + .8 * ((i * .37) % 1)))
  }
  g.setAttribute('position', new T.Float32BufferAttribute(origin, 3))
  g.setAttribute('launch', new T.Float32BufferAttribute(launch, 4))
  g.setAttribute('seed', new T.Float32BufferAttribute(seed, 2))
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: {dusk: twilight, clock: windClock},
    vertexShader: `attribute vec4 launch;attribute vec2 seed;uniform float clock;varying float fade;
      void main(){
        const float g=9.8;
        float whole=(launch.y+sqrt(launch.y*launch.y+2.*g*launch.w))/g, life=fract(clock/whole+seed.x), t=life*whole;
        vec4 view=viewMatrix*vec4(position+vec3(launch.x*t,launch.y*t-.5*g*t*t,launch.z*t),1.);
        fade=smoothstep(0.,.06,life)*(1.-smoothstep(.90,1.,life))*(1.-smoothstep(45.,80.,-view.z));
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(seed.y*(1.+.6*life)*900./-view.z,1.,26.);
      }`,
    fragmentShader: `uniform float dusk;varying float fade;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=length(p*vec2(1.25,1.)), glint=1.-smoothstep(.02,.2,length(p+vec2(.1,.12)));
        float body=1.-smoothstep(.2,.5,r);
        gl_FragColor=vec4(mix(vec3(.62,.90,.96),vec3(1.),glint)*mix(1.,.42,dusk),body*fade*(.5+.4*glint));
      }`,
  })
  const drops = new T.Points(g, material)
  drops.frustumCulled = false
  drops.name = 'Droplets'
  scene.add(drops)
}

// Tongues of flame on crossed sheets that always face the visitor.
export function flames(scene, spots) {
  const g = new T.PlaneGeometry(1, 1, 1, 6).translate(0, .5, 0)
  const mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `varying vec2 st;varying float own;
      void main(){
        vec3 home=instanceMatrix[3].xyz;
        own=fract(home.x*3.17+home.z*1.31);
        st=uv;
        vec4 view=viewMatrix*vec4(home,1.);
        vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
        float s=instanceMatrix[0][0], h=instanceMatrix[1][1]*(.88+.16*sin(windClock*7.3+own*20.)+.09*sin(windClock*12.7+own*9.));
        view.xyz+=vec3(1.,0.,0.)*position.x*s+up*position.y*h;
        view.x+=position.y*position.y*(.10*sin(windClock*5.1+own*30.)+.16*gustAt(home.xz))*s;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `uniform float windClock;varying vec2 st;varying float own;
      void main(){
        float y=st.y, t=windClock*1.9+own*11.;
        float x=(st.x-.5)*2.+.24*y*sin(y*7.-t*4.)+.12*y*sin(y*15.-t*6.7);
        float wide=max(.001,.72*sqrt(max(0.,y+.03))*(1.-y)*1.75);
        float body=1.-smoothstep(wide*.35,wide,abs(x));
        body*=smoothstep(0.,.07,y)*(1.-smoothstep(.86,.97,y));
        float core=1.-smoothstep(0.,wide*.5,abs(x)+.55*y);
        vec3 tone=mix(vec3(1.,.27,.04),vec3(1.,.72,.22),core);
        gl_FragColor=vec4(tone*(1.05+.7*core),body*.85);
      }`,
  }), spots.length)
  mesh.material.onBeforeCompile = shader => { blow(shader) }
  const m = new T.Matrix4()
  spots.forEach(([x, y, z, w, h], i) => mesh.setMatrixAt(i, m.makeScale(w, h, w).setPosition(x, y, z)))
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  mesh.name = 'Flames'
  scene.add(mesh)
}
