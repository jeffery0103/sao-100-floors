import * as T from '../three.module.min.js'
import { blow } from './wind.js'

// Thin kitchen smoke. A few soft puffs climb from each pot, spread and bend downwind.
const puffs = 9
export function chimneySmoke({scene, chimneys, twilight}) {
  const g = new T.PlaneGeometry(1, 1), count = chimneys.length * puffs
  const seeds = new Float32Array(count)
  const mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: {dusk: twilight},
    vertexShader: `attribute float seed;varying vec2 st;varying float fade,turn;
      void main(){
        vec3 home=instanceMatrix[3].xyz;
        float k=fract(home.x*.317+home.z*.713), life=fract(windClock*(.055+.02*k)+seed+k);
        float gust=gustAt(home.xz);
        vec3 p=home+vec3(0.,.15+life*4.6*(1.-.18*life),0.);
        p.xz+=windWay*life*life*(1.6+3.2*gust);
        p.x+=.26*life*sin(windClock*.9+seed*20.+life*7.);
        p.z+=.26*life*cos(windClock*.7+seed*17.+life*6.);
        // Each household lights its stove for part of the day.
        float lit=smoothstep(-.35,.1,sin(windClock*.043+k*6.283));
        fade=lit*smoothstep(0.,.10,life)*pow(1.-life,1.35);
        turn=seed*6.+windClock*.13;
        st=uv-.5;
        vec4 view=viewMatrix*vec4(p,1.);
        fade*=1.-smoothstep(130.,230.,-view.z);
        view.xy+=position.xy*(.34+2.0*life);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `uniform float dusk;varying vec2 st;varying float fade,turn;
      void main(){
        float a=atan(st.y,st.x)+turn, r=length(st)*(1.+.13*sin(a*3.)+.07*sin(a*5.+turn*3.));
        float body=1.-smoothstep(.06,.48,r);
        vec3 tone=mix(vec3(.80,.80,.79),vec3(.50,.47,.58),dusk);
        gl_FragColor=vec4(tone,body*body*fade*.40);
        if(gl_FragColor.a<.004) discard;
      }`,
  }), count)
  mesh.material.onBeforeCompile = blow
  const m = new T.Matrix4()
  chimneys.forEach(([x, y, z], i) => {
    for (let k = 0; k < puffs; k++) {
      mesh.setMatrixAt(i * puffs + k, m.makeTranslation(x, y, z))
      seeds[i * puffs + k] = k / puffs
    }
  })
  g.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 1))
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  mesh.name = 'Chimney smoke'
  scene.add(mesh)
  return mesh
}
