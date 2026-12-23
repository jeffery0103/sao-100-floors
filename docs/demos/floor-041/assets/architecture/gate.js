import { lampGlass } from '../materials/palette.js'
import { archStone, casting } from './stone.js'
import { sculptor } from './sculpt.js'
import { whiteCat } from './cat.js'

// The Moontide Gate. A full moon ring stands in the harbour steps, enamel waves
// climb both shoulders towards the crown, and two white cats keep the piers.
const marble = 0xfff7e4, pearl = 0xfffcf2, sand = 0xedd4ac, stone = 0xd5b790,
  gold = 0xf0b858, bronze = 0xac6a34, teal = 0x167788, lapis = 0x204968,
  azure = 0x69dce3, blush = 0xe8a38a, glow = lampGlass(0xffe6a2), moonlight = 0xfff1d2
const hub = [0,3.66,-7.75], opening = 2.86, rim = 3.52
const {sin, cos, abs, PI: pi} = Math

export function mirrored(T,shape) {
  return new T.Shape(shape.getPoints(10).map(p => new T.Vector2(-p.x,p.y)).reverse())
}
// A breaking crest. Its base sits on the ring and its lip curls towards +x.
export function crest(T) {
  const s = new T.Shape()
  s.moveTo(-.3,-.06)
  s.bezierCurveTo(-.3,.34,-.12,.66,.2,.66)
  s.bezierCurveTo(.45,.66,.5,.34,.3,.29)
  s.bezierCurveTo(.17,.27,.13,.42,.24,.46)
  s.bezierCurveTo(.06,.51,-.04,.3,.1,.14)
  s.bezierCurveTo(.15,.08,.22,.02,.31,-.06)
  s.closePath()
  return s
}
// The lit part of a moon. Phase -1 is full, 0 is half and 1 is new.
export function phase(T,r,k) {
  const s = new T.Shape()
  for (let i=0; i<=24; i++) {
    const a = -pi/2+pi*i/24
    s[i ? 'lineTo' : 'moveTo'](r*cos(a),r*sin(a))
  }
  for (let i=1; i<24; i++) {
    const a = pi/2-pi*i/24
    s.lineTo(r*k*cos(a),r*sin(a))
  }
  s.closePath()
  return s
}
export function star(T,points,R,r) {
  const s = new T.Shape()
  for (let i=0; i<2*points; i++) {
    const a = i*pi/points, d = i%2 ? r : R
    s[i ? 'lineTo' : 'moveTo'](d*sin(a),d*cos(a))
  }
  s.closePath()
  return s
}

export function gateDetails({T,scene,ball,cyl,cityLight,twilight,clock}) {
  const make = (p=(x,y,z) => [x,y,z],solid=false) =>
    sculptor({T,scene,p,a:0,solid,name:'月潮之門',cityLight,twilight,light:[0,3.66,-6.9]})
  const gate = make(), [,cy,cz] = hub
  const {piece,box,turn,column,run,dentil,rod,strut,spine} = gate
  const bead = gate.ball, hoop = gate.rim
  const on = (r,t,y=cy) => [r*sin(t),y+r*cos(t)]
  // Turn a [radius, depth] section around the axis of the opening.
  function band(part,col,points,z=cz,y=cy) {
    const g = new T.LatheGeometry([...points,points[0]].map(p => new T.Vector2(...p)),160).rotateX(pi/2)
    part.piece(col,g,0,y,z)
  }

  // Ring: bonded marble, a lapis channel and rope-thin gold mouldings.
  const count = 40, step = 2*pi/count
  const block = archStone(opening+.04,rim,step,.92,.018,4)
  for (let i=0; i<count; i++) piece(i%2 ? marble : sand,block,0,cy,cz,(i+.5)*step)
  band(gate,lapis,[[3.03,.44],[3.03,.49],[3.36,.49],[3.36,.44]])
  band(gate,gold,[[2.8,-.3],[2.8,.47],[2.85,.52],[2.92,.5],[2.94,.44],[2.94,-.3]])
  for (const [r,w] of [[3.03,.028],[3.36,.028],[3.5,.045]]) {
    band(gate,gold,Array.from({length:12},(_,i) => [r+w*cos(i*pi/6),.49+w*sin(i*pi/6)]))
  }
  const bezel = new T.TorusGeometry(.134,.015,8,32)
  // Phases wane from the full moon at the crown down each side.
  for (let i=-10; i<=10; i++) {
    const t = i*pi/12, [x,y] = on(3.195,t), k = -1+1.72*abs(t)/pi
    const moon = casting(phase(T,.1,Math.max(-.999,k)),.05,.006)
    piece(moonlight,moon,x,y,cz+.52,i>0 ? pi : 0)
    piece(gold,bezel,x,y,cz+.5)

    if (i<10) {
      const [u,v] = on(3.195,t+pi/24)
      bead(gold,u,v,cz+.5,.026,.026,.02)
    }
  }

  // Waves grow as they climb. A gilt edge sits behind each enamel crest.
  const lip = crest(T), shapes = [lip,mirrored(T,lip)]
  const [enamel,gilt,foam] = [[.2,.022],[.13,.02],[.24,.012]].map(([d,b]) => shapes.map(s => casting(s,d,b)))
  for (const s of [-1,1]) for (let i=0; i<11; i++) {
    const t = s*(.245+.172*i), size = 1.22-.052*i, k = s>0 ? 1 : 0
    const [x,y] = on(rim-.03,t)
    piece(gold,gilt[k],...on(rim-.02,t),cz+.1,-t,size*1.13)
    piece(i%2 ? lapis : teal,enamel[k],x,y,cz+.16,-t,size)
    const [u,v] = on(rim+.02,t+s*.028)
    piece(i%2 ? azure : pearl,foam[k],u,v,cz+.17,-t,size*.46)
  }

  // Crown: a gilt crescent cradles the lamp of the full moon.
  const top = cy+rim
  turn(marble,0,top-.1,cz,[[0,0],[.62,0],[.62,.1],[.5,.15],[.42,.28],[.3,.36],[.3,.42],[0,.42]],48)
  turn(gold,0,top+.3,cz,[[0,0],[.36,0],[.4,.05],[.36,.1],[.16,.16],[.1,.3],[0,.3]],40)
  const horn = new T.Shape(), my = top+1.3
  for (let i=0; i<=48; i++) {
    const a = -pi*1.24+pi*1.48*i/48
    horn[i ? 'lineTo' : 'moveTo'](.86*cos(a),.86*sin(a))
  }
  for (let i=48; i>=0; i--) {
    const a = -pi*1.24+pi*1.48*i/48
    // The inner edge rises, leaving two sharp horns.
    const b = Math.sqrt(Math.max(0,1-((i-24)/24)**2))
    horn.lineTo((.86-.3*b)*cos(a),(.86-.3*b)*sin(a))
  }
  horn.closePath()
  piece(gold,casting(horn,.24,.03),0,my,cz)
  // The small core feeds the lantern halos. The pearl around it stays smooth.
  ball(glow,0,my+.06,cz,.28,.28,.28)
  bead(moonlight,0,my+.06,cz,.43,.43,.43)
  for (const s of [-1,1]) {
    spine(gold,[[.3,top+.2,.05],[.62,top+.12,.06],[.86,top+.34,.055],[.74,top+.56,.045],[.58,top+.44,.03],[.66,top+.36,.012]]
      .map(([x,y,r]) => [s*x,y,r]),cz+.2,44,14)
  }
  strut(gold,[0,my+.92,cz],[0,my+1.42,cz],.045,.008)
  piece(gold,casting(star(T,8,.25,.075),.06,.01),0,my+1.02,cz)
  // Armillary hoops turn around the moon, against the ring below.
  const orbit = make((x,y,z) => [x,my+.06+y,cz+z])
  orbit.rim(gold,0,0,0,1.12,.026)
  orbit.rim(gold,0,0,0,1.02,.016)
  for (let i=0; i<12; i++) orbit.ball(i%3 ? gold : azure,1.12*sin(i*pi/6),0,1.12*cos(i*pi/6),.05,.05,.05)
  const hoops = orbit.finish()
  hoops.rotation.order = 'ZXY'
  hoops.rotation.z = .42

  // An astrolabe floats just inside the opening and keeps slow time.
  const dial = make((x,y,z) => [x,cy+y,cz+z])
  band(dial,gold,[[2.6,-.02],[2.6,.02],[2.65,.035],[2.7,.02],[2.7,-.02],[2.65,-.035]],0,0)
  const small = casting(star(T,4,.13,.034),.03,.006), large = casting(star(T,8,.22,.06),.035,.007)
  for (let i=0; i<72; i++) {
    const t = i*pi/36
    if (i%6) dial.piece(gold,once(T),...on(i%3 ? 2.55 : 2.52,t,0),0,-t,i%3 ? .7 : 1)
    else dial.piece(i%18 ? gold : pearl,i%18 ? small : large,...on(2.5,t,0),.02,-t)
  }
  const hands = dial.finish()

  // Piers clasp the ring. Paired columns carry the guardians.
  for (const s of [-1,1]) {
    const x = s*3.86, z = -7.56
    box(stone,x,.2,z,1.72,.4,2.06)
    box(marble,x,.74,z,1.56,.7,1.9)
    box(gold,x,1.1,z,1.62,.05,1.96)
    box(sand,x,1.17,z,1.6,.1,1.94)
    box(marble,x,2.7,z-.28,1.24,3,1.14)
    for (const side of [-1,1]) column(x+side*.45,1.22,z+.62,2.92,.155)
    // Enamel niche with a falling chain of stars.
    box(gold,x,2.62,z+.3,.56,2.34,.05)
    box(lapis,x,2.62,z+.325,.48,2.26,.05)
    for (let j=0; j<5; j++) {
      piece(j===2 ? pearl : gold,j===2 ? large : small,x,1.76+j*.43,z+.37)
      if (j<4) bead(azure,x,1.975+j*.43,z+.365,.028,.028,.02)
    }
    box(sand,x,4.23,z,1.52,.2,1.86)
    for (const side of [-1,1]) {
      run([x-.78,4.4,z+side*.95],[x+.78,4.4,z+side*.95],.16,dentil(marble,.13))
      run([x+side*.78,4.4,z-.92],[x+side*.78,4.4,z+.92],.16,dentil(marble,.13))
    }
    box(marble,x,4.4,z,1.5,.16,1.84)
    box(teal,x,4.51,z,1.68,.07,2.02)
    box(gold,x,4.565,z,1.74,.045,2.08)
    box(marble,x,4.63,z,1.8,.09,2.14)
    turn(teal,x,4.67,z+.1,[[0,0],[.68,0],[.74,.06],[.74,.13],[.66,.19],[0,.19]],56)
    hoop(gold,x,4.77,z+.1,.74,.025)
    const cat = make((u,v,w) => [x+u,4.86+v,z+.1+w],true)
    whiteCat(T,cat,s)
    const mesh = cat.finish()
    mesh.scale.setScalar(.98)
    mesh.rotation.y = -s*.3

    // A moon lantern hangs from a wave-shaped bracket on the outer face.
    const lx = x+s*1.22, ly = 3.12, lz = z+.1
    spine(gold,[[.62,3.55,.045],[.78,3.98,.045],[1.12,4.06,.04],[1.36,3.84,.034],[1.24,3.66,.026],[1.12,3.76,.012]]
      .map(([u,v,r]) => [x+s*u,v,r]),lz,44,12)
    rod(bronze,.012,[lx,4.02,lz],[lx,ly+.4,lz])
    turn(teal,lx,ly,lz,[[.25,.2],[.27,.22],[.2,.3],[.08,.37],[.03,.44],[0,.44]],32)
    turn(gold,lx,ly,lz,[[0,-.4],[.03,-.36],[.07,-.31],[.2,-.27],[.225,-.23],[.2,-.2],[0,-.2]],32)
    cyl(lx,ly,lz,.17,.42,lampGlass(0xffd57b))
    for (let j=0; j<8; j++) {
      const a = j*pi/4
      rod(gold,.012,[lx+.19*sin(a),ly-.22,lz+.19*cos(a)],[lx+.19*sin(a),ly+.22,lz+.19*cos(a)])
    }
    for (const h of [-.05,.2]) hoop(gold,lx,ly+h,lz,.195,.014)
  }

  // The tide runs out from the threshold in brass and enamel.
  for (let i=0; i<9; i++) {
    const x = (i-4)*.56
    const flat = casting(shapes[i<4 ? 0 : 1],.02,.004).rotateX(-pi/2)
    if (i!==4) piece(i%2 ? teal : gold,flat,x,.705,-6.62,0,.62)
  }
  const mesh = gate.finish()
  mesh.onBeforeRender = () => {
    hands.rotation.z = -clock.value*.045
    hoops.rotation.y = clock.value*.16
  }
}
let tick
function once(T) {
  return tick ??= new T.BoxGeometry(.022,.09,.024)
}

export function gateBase({T,box,mesh,cream,pot,plantSide,clock}) {
  for (let i = 0; i < 4; i++) box(cream, 0, 0.09 + 0.17 * i, -7.75, 8 - i * 0.55, 0.18, 4.5 - 0.66 * i)
  for (let s of [-1, 1]) {
    pot(s * 4.6, -5.85)
    plantSide?.(s)
  }
  // A window onto another shore. The picture lies well behind the ring, so it
  // slides against the opening as the visitor moves.
  mesh(
    new T.CircleGeometry(opening,128),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {t:clock},
      vertexShader: `varying vec2 at; varying vec3 ray;
        void main(){
          at=position.xy;
          vec4 w=modelMatrix*vec4(position,1.);
          ray=w.xyz-cameraPosition;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `varying vec2 at; varying vec3 ray;
        uniform float t;
        float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        float fbm(vec2 p){ return .54*noise(p)+.29*noise(p*2.1+7.)+.17*noise(p*4.3+3.); }
        void main(){
          float r=length(at)/${opening.toFixed(2)}, a=atan(at.y,at.x);
          // The surface trembles more towards the rim.
          vec2 wave=vec2(noise(at*2.3+t*.35),noise(at*2.3-t*.31+9.))-.5;
          vec2 slope=clamp(ray.xy/max(abs(ray.z),.4),vec2(-1.6),vec2(1.6));
          vec2 p=at+slope*4.5+wave*(.07+.55*smoothstep(.6,1.,r));
          float sea=-1.02;
          vec2 moonAt=vec2(0.,1.15);
          float m=length(p-moonAt);
          vec3 c=mix(vec3(.02,.33,.47),vec3(.012,.05,.21),smoothstep(sea,2.6,p.y));
          c+=vec3(.42,.3,.24)*exp(-2.6*abs(p.y-sea));
          // Cloud arms wind around the moon.
          float q=atan(p.y-moonAt.y,p.x-moonAt.x);
          float arm=.5+.5*sin(3.*q+5.2*log(m+.35)-t*.22+2.6*fbm(p*.9));
          c+=vec3(.06,.36,.52)*pow(arm,2.4)*(.35+fbm(p*1.6+t*.03))*smoothstep(.75,1.5,m)*exp(-.17*m);
          vec2 cell=floor(p*7.), f=fract(p*7.)-.5;
          float seed=hash(cell);
          c+=vec3(1.,.92,.75)*step(.86,seed)*smoothstep(.16,0.,length(f+.5*vec2(hash(cell+3.),hash(cell+8.))-.25))
            *(.6+.5*sin(t*1.7+seed*90.))*1.5;
          c+=vec3(.55,.75,.82)*(.62*exp(-2.1*max(0.,m-.8))+.2*exp(-.7*m));
          float face=.8+.34*fbm(p*2.6+4.)-.3*smoothstep(.5,.72,fbm(p*1.7+1.));
          c=mix(c,vec3(1.12,1.04,.86)*face,1.-smoothstep(.8,.825,m));
          // Twin peaks on the horizon share the outline of a cat's ears.
          float ear=max(0.,.62-abs(abs(p.x+2.05)-.5)*1.5)+.24*exp(-.5*pow(p.x+2.05,2.))+.05*noise(vec2(p.x*7.,1.));
          float isle=smoothstep(sea+ear*.95+.012,sea+ear*.95-.012,p.y)*step(abs(p.x+2.05),1.9);
          c=mix(c,vec3(.018,.12,.2),isle);
          if(p.y<sea){
            float d=sea-p.y, far=1./(d+.09);
            float swell=noise(vec2(p.x*far*.55+t*.12,far*5.+t*.75))+.5*noise(vec2(p.x*far*1.6-t*.2,far*12.+t*1.1));
            c=mix(vec3(.05,.42,.5),vec3(.008,.085,.17),smoothstep(0.,2.4,d));
            c+=vec3(.03,.19,.23)*smoothstep(.7,1.2,swell);
            float path=exp(-pow((p.x+.25*(swell-.7))/(.42+.42*d),2.));
            c+=vec3(1.7,1.38,.9)*path*smoothstep(.62,1.12,swell+.2*path)*(.9+.3*exp(-d));
          }
          // Light collects at the rim like foam drawn along a hull.
          float flow=fbm(vec2(a*3.2+t*.24,r*7.-t*.5))+.5*fbm(vec2(a*8.-t*.33,r*13.));
          float edge=smoothstep(.77,1.,r);
          c=mix(c,vec3(.12,.75,.9),edge*.42);
          c+=vec3(.42,1.,1.12)*edge*smoothstep(.62,1.02,flow)*1.25;
          c+=vec3(.75,1.15,1.2)*smoothstep(.955,1.,r);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
    ...hub,
  )
}
