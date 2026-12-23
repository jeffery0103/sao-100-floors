import { archStone } from './stone.js'
import { sculptor } from './sculpt.js'

// The Mist Springs. Hot water has laid down pale terraces for centuries: it
// spills from bowl to bowl and gathers in a clear basin, where yuzu float.
const pearl = 0xfffcf2, marble = 0xfff7e4, sand = 0xedd4ac, stone = 0xd5b790, oak = 0xb98350
const {sin, cos, abs, hypot, PI: pi} = Math, tau = 2*pi
const surface = .145

export function hotSpring({T,scene,x,y,z,r,index=0,bearing=0,cityLight,twilight,clock}) {
  const name = '霧泉湯池', p = (u,v,w) => [x+u,y+v,z+w]
  const make = (q=p,a=0) => sculptor({T,scene,p:q,a,name,cityLight,twilight,light:[x,y+.2,z],solid:true})
  const bath = make(), {piece,box,turn,loft,ball} = bath
  const wander = (t,k) => .5*sin(5*t+k)+.32*sin(9*t+2.3*k)+.18*sin(17*t+k*k)

  // Worn paving stones, each a little higher or lower than the next.
  turn(stone,0,0,0,[[r+1.5,-.5],[r+1.5,-.05],[r+1.46,-.02],[r+.2,-.02]],128)
  const n = Math.round(tau*(r+.9)/.78)
  for (const [ring,[a,b]] of [[r+.38,r+.86],[r+.875,r+1.44]].entries()) {
    const step = tau/n, slab = archStone(a,b,step,.09,.014,4,.008).rotateX(-pi/2)
    for (let i=0; i<n; i++) piece([sand,marble,sand,stone,sand][(i*3+ring*2)%5],slab,0,-.012+.012*sin(i*2.7+ring),0,0,1,(i+.5*ring)*step)
  }

  // The rim is a crust of mineral, scalloped by the water that made it.
  loft(i => i<4 ? sand : pearl,[[.44,.0],[.43,.07],[.38,.14],[.3,.19],[.2,.215],[.1,.205],[.03,.17],[-.02,.1],[-.03,-.06]].map(([out,h],i) =>
    Array.from({length:361},(_,j) => {
      const t = (j%360)*tau/360, scallop = abs(sin(t*Math.round(r*5)+.6*sin(3*t+index)))
      const R = r+out+(i>4 ? .035 : .06)*wander(t,index+1)-(i>5 ? .07*(1-scallop) : 0)
      return [R*sin(t),h+.022*wander(t*2,index+3)*(i>1 && i<7 ? 1 : 0),R*cos(t)]
    })))

  // Travertine terraces stand behind the basin, each bowl feeding those below.
  const c = cos(bearing), s = sin(bearing), spring = new T.Vector2(-s*r*.93,-c*r*.93)
  const terraces = new T.Group(), rock = make((u,v,w) => p(c*u+s*w,v,-s*u+c*w),bearing)
  terraces.position.set(x,y,z)
  terraces.rotation.y = bearing
  scene.add(terraces)
  const back = -(r+.72), falls = [], hand = index%2 ? -1 : 1
  // [across, forward, height of the lip, radius, bowls or basin fed]
  const bowls = [
    [0,-.1,1.98,.5,[1,2]], [-.6,.02,1.56,.5,[3,4]], [.58,.06,1.36,.52,[4,5]],
    [-1.02,.24,1.04,.48,[6]], [-.1,.42,.95,.58,[6,7]], [1,.3,.8,.5,[7,-1]],
    [-.68,.72,.53,.54,[-1,-2]], [.48,.8,.44,.56,[-1,-2]],
  ]
  for (const [k,[u,w,h,R,feeds]] of bowls.entries()) {
    const cx = hand*u, cz = back+w
    // Lobed lips swell over hanging folds, like petals that turned to stone.
    const petals = 7+k%3, lobe = t => .11*abs(sin(petals*t/2+k))+.05*wander(t,k+index)
    const profile = [[.5,-.1,0],[.46,h-.95,.2],[.5,h-.66,.5],[.66,h-.42,.9],[.84,h-.24,1],[.95,h-.11,1],[1,h-.03,1],[1,h+.012,1],
      [.95,h+.02,1],[.89,h-.02,1],[.8,h-.1,.8],[.4,h-.16,.3],[.01,h-.17,0]].map(([q,v,l]) => [q,Math.max(-.1,v),l])
    rock.loft((i,j) => i<6 && (j>>2)%9===3 ? sand : i<4 ? marble : pearl,profile.map(([q,v,l],i) => Array.from({length:145},(_,j) => {
      const t = (j%144)*tau/144, fold = i<6 ? .05*abs(sin(t*14+k))*l : 0
      const d = R*(q+l*lobe(t))+fold
      return [cx+d*sin(t),v+(i>4 && i<9 ? .018*sin(petals*t+k) : 0),cz+.86*d*cos(t)]
    })))
    const pool = new T.Mesh(ripple(T,R*.98,.86),bathWater(T,{clock,twilight,r:R*.98,shallow:1}))
    pool.position.set(cx,h-.012,cz)
    pool.name = name
    terraces.add(pool)
    for (const to of feeds) {
      const next = bowls[to]
      const aim = next ? Math.atan2(hand*(next[0]-u),next[1]-w) : hand*(to===-1 ? -.3 : .5)
      const d = R*(1+lobe(aim+tau)), floor = next ? next[2]-.02 : surface
      falls.push({from:[cx+d*sin(aim),h,cz+.86*d*cos(aim)],out:[sin(aim),cos(aim)],width:next ? .3 : .38,drop:h-floor})
    }
  }
  const sheets = new T.Mesh(ribbons(T,falls),new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true, depthWrite:false, uniforms:{t:clock,dusk:twilight},
    vertexShader:`varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 v; uniform float t,dusk;
      float h(float x){ return fract(sin(x*91.7)*4375.5); }
      float n(float x){ float i=floor(x),f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
      void main(){
        float x=fract(v.x), strand=n(v.x*17.+.5*sin(v.y*5.-t*3.))*.6+n(v.x*39.+7.)*.4;
        float run=n(v.y*6.-t*5.5+6.*n(v.x*13.));
        float side=smoothstep(0.,.2,x)*smoothstep(1.,.8,x);
        float white=smoothstep(.42,.9,strand*.7+run*.5)+.45*smoothstep(.75,1.,v.y);
        vec3 c=mix(vec3(.3,.68,.7),vec3(.93,1.,1.),white)*mix(1.,.6,dusk);
        gl_FragColor=vec4(c,side*(.3+.6*white));
        #include <colorspace_fragment>
      }`,
  }))
  sheets.name = name
  terraces.add(sheets)
  rock.finish()

  // A split-log seat rests on two boulders.
  const seat = r+.79
  box(oak,0,.455,seat,1.92,.13,.44)
  for (const side of [-1,1]) {
    ball(sand,side*.68,.18,seat,.24,.26,.2,.1*side,.4)
    ball(marble,side*.5,.06,seat+.02,.12,.09,.13)
  }

  // Yuzu drift about in twos and threes.
  const fruit = make((u,v,w) => p(u,surface+v,w)), count = Math.round(r*3)
  for (let i=0; i<count; i++) {
    // Three fruits share a centre and keep clear of one another.
    const g = Math.floor(i/3), t = g*2.4+1, d = r*(.42+.4*((g*.618)%1)), q = g*1.3+(i%3)*2.2, gap = .2+.05*(i%3)
    const u = d*sin(t)+gap*sin(q), w = d*cos(t)+gap*cos(q), s = .105+.02*sin(i*4)
    fruit.ball(i%4 ? 0xf2b01e : 0xe9c437,u,.02,w,s,s*.86,s,.3*sin(i),i)
    fruit.cyl(0x5f7a34,u,.02+s*.86,w,.014,.02)
    if (i%3===0) fruit.taper(0x4c7a35,[u,.03+s*.8,w],[u+.13*sin(i),.05+s,w+.13*cos(i)],[.035*cos(i),0,-.035*sin(i)],[0,.006,0],2,8)
  }
  const floating = fruit.finish()
  const water = new T.Mesh(ripple(T,r+.02,1),bathWater(T,{clock,twilight,r,shallow:0,spring}))
  water.position.set(...p(0,surface,0))
  water.name = name
  scene.add(water)
  water.onBeforeRender = () => {
    floating.rotation.y = .05*sin(clock.value*.11+index)
    floating.position.y = y+surface+.006*sin(clock.value*1.3+index)
  }
  bath.finish()
}

function ripple(T,r,depth) {
  return new T.CircleGeometry(r,96).rotateX(-pi/2).scale(1,1,depth)
}

function ribbons(T,falls) {
  const position = [], uv = [], index = []
  for (const [k,{from,out,width,drop}] of falls.entries()) {
    const base = position.length/3, l = hypot(...out), [ox,oz] = out.map(v => v/l)
    for (let i=0; i<=16; i++) for (let j=0; j<=8; j++) {
      const t = i/16, s = j/8-.5, reach = -.05+.05*Math.min(1,t*6)+.17*t*Math.sqrt(drop)
      const w = width*(1-.25*t)
      position.push(from[0]+ox*reach+oz*s*w,from[1]+.022*(1-t)-drop*t*t,from[2]+oz*reach-ox*s*w)
      uv.push(k*2+j/8*.999,t)
      if (i && j) index.push(base+(i-1)*9+j-1,base+i*9+j-1,base+i*9+j,base+(i-1)*9+j-1,base+i*9+j,base+(i-1)*9+j)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  return g
}

// Clear mineral water over a pale bed. Colour comes only from its depth.
function bathWater(T,{clock,twilight,r,shallow,spring=new T.Vector2()}) {
  return new T.ShaderMaterial({
    uniforms:{t:clock,dusk:twilight,r:{value:r},shallow:{value:shallow},spring:{value:spring}},
    vertexShader:`varying vec2 at; varying vec3 ray;
      void main(){ at=position.xz; vec4 w=modelMatrix*vec4(position,1.); ray=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`varying vec2 at; varying vec3 ray; uniform float t,dusk,r,shallow; uniform vec2 spring;
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y); }
      float swell(vec2 p){
        float d=length(p-spring);
        return .5*noise(p*2.3+t*vec2(.3,.21))+.3*noise(p*4.7-t*vec2(.33,.4))
          +(1.-shallow)*.42*sin(17.*d-t*4.6)*exp(-1.15*d);
      }
      float web(vec2 p){
        float a=1.-abs(2.*noise(p+vec2(t*.23,-t*.15))-1.), b=1.-abs(2.*noise(p*1.37-vec2(t*.18,t*.22)+4.)-1.);
        return pow(a*b,3.);
      }
      float bedAt(vec2 p){
        // Three worn ledges step down to the middle.
        float q=length(p)/r+.05*(noise(p*2.2)-.5);
        return mix(.16+.27*smoothstep(.93,.87,q)+.34*smoothstep(.7,.63,q)+.42*smoothstep(.42,.33,q),.1,shallow);
      }
      void main(){
        float e=.03;
        vec2 slope=vec2(swell(at+vec2(e,0.))-swell(at),swell(at+vec2(0.,e))-swell(at))/e;
        vec3 n=normalize(vec3(-.07*slope.x,1.,-.07*slope.y)), d=normalize(ray), b=refract(d,n,1./1.33);
        vec2 way=b.xz/max(.25,-b.y);
        float depth=bedAt(at); depth=bedAt(at+way*depth);
        vec2 p=at+way*depth;
        float grain=noise(p*9.)*.5+noise(p*23.)*.3+noise(p*51.)*.2;
        vec3 bed=vec3(.93,.87,.74)*(.72+.36*grain);
        float ledge=bedAt(p+vec2(.03))-bedAt(p-vec2(.03));
        bed*=1.+1.6*clamp(ledge,-.2,.12);
        bed*=.86+1.15*web(p*2.4)*(1.-.4*dusk);
        float path=depth*(1.+1./max(.35,-b.y));
        vec3 c=bed*exp(-path*vec3(1.05,.2,.18))+vec3(.005,.07,.08)*(1.-exp(-path));
        c*=mix(vec3(.92),vec3(.42,.62,.72),dusk);
        // Lamps under the lowest ledge warm the water after dark.
        c+=dusk*vec3(.05,.2,.2)*smoothstep(1.,.2,length(p)/r)*(.55+.45*grain);
        float cosine=max(0.,-dot(d,n)), mirror=.02+.98*pow(1.-cosine,5.);
        vec3 up=reflect(d,n);
        vec3 sky=mix(mix(vec3(.74,.86,.88),vec3(.3,.56,.78),smoothstep(0.,.8,up.y)),
          mix(vec3(.2,.2,.34),vec3(.03,.07,.18),smoothstep(0.,.7,up.y)),dusk);
        c=mix(c,sky,mirror*.8);
        c+=mix(vec3(1.,.95,.8),vec3(.45,.6,.85),dusk)*pow(max(0.,dot(up,normalize(vec3(-.45,.62,-.4)))),220.)*.9;
        // Fine bubbles collect where the hot water comes in.
        float foam=(1.-shallow)*smoothstep(1.15,.1,length((at-spring)*vec2(.75,1.)))*smoothstep(.52,.8,noise(at*13.+vec2(0.,-t*1.1)));
        c=mix(c,vec3(.9,.98,.97)*mix(1.,.5,dusk),.7*foam);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
}
