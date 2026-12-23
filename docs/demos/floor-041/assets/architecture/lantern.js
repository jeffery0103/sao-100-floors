import { archStone, casting } from './stone.js'
import { sculptor } from './sculpt.js'
import { crest, mirrored, phase, star } from './gate.js'

// The Three-Ring Light. After sunset a slow swell of light climbs the leaded
// windows to the lamp, where rings for tide, moon and star turn around it.
const marble = 0xfff7e4, pearl = 0xfffcf2, sand = 0xedd4ac, stone = 0xd5b790,
  gold = 0xf0b858, bronze = 0xac6a34, teal = 0x167788, lapis = 0x204968,
  azure = 0x69dce3, blush = 0xe8a38a, moonlight = 0xfff1d2, iron = 0x173849
const {sin, cos, PI: pi} = Math, tau = 2*pi
const storey = 7.24, foot = 1.57
const radius = y => 4.96-(y-1.58)*.106

export function moonTower({T,scene,x,z,yaw,cityLight,twilight,clock}) {
  const c = cos(yaw), s = sin(yaw), name = '三環燈塔'
  const p = (u,v,w) => [x+c*u+s*w,v,z-s*u+c*w]
  const make = (q=p) => sculptor({T,scene,p:q,a:yaw,name,cityLight,twilight,solid:true})
  const tower = make()
  const {piece,box,ball,cyl,rod,rim,turn,spine,ring,dentil,baluster} = tower
  const panes = glazing(T)
  const on = (t,y,r) => [r*sin(t),y,r*cos(t)]
  const lip = crest(T), lips = [lip,mirrored(T,lip)]
  const cast = (shape,depth,bevel) => {
    const g = new T.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:6})
    return g.translate(0,0,bevel-depth/2)
  }
  const wave = cast(lip,.16,.02), gilt = cast(lip,.1,.02), curl = cast(lips[1],.2,.012)
  const small = casting(star(T,4,.13,.034),.03,.006), large = casting(star(T,8,.22,.06),.035,.007)

  // Three steps, then a moulded plinth.
  turn(sand,0,1.6,0,[[5.31,0],[5.31,.22],[5.27,.25],[5.17,.25],[5.17,.47],[5.13,.5],[5.05,.5],[5.05,.72],[5,.76],[4.8,.76]],120)
  rim(gold,0,1.85,0,5.29,.022)
  rim(gold,0,2.1,0,5.15,.022)
  for (const r of [5.41,8.59]) rim(gold,0,1.607,0,r,.045)
  // Sea wall coping with bronze mooring rings.
  turn(marble,0,0,0,[[9.5,1.3],[9.86,1.3],[9.94,1.38],[9.94,1.52],[9.86,1.6],[9.3,1.602]],128)

  const half = [.86,.8,.66], bay = pi/4
  for (let j=0; j<3; j++) {
    const y = foot+j*storey, crown = y+storey
    const r0 = radius(y), r1 = radius(crown)
    // Recessed mortar behind staggered courses of individually cut limestone.
    turn(0x907966,0,0,0,[[r0,y],[r1,crown]],128)
    const shades=[0xbba485,0xe5d0ac,0xe6dac1,0xcab395,0xf1e3c9,0xd4bea0]
    const count=24-4*j
    for(let row=0;row<11;row++) for(let k=0;k<count;k++){
      const seed=Math.sin(k*37+row*67+j*27)
      const angle=(k+.5*(row%2))*tau/count
      const face=(t,dy,inset)=>{
        const h=y+(row+dy)*storey/11
        return on(angle+(.016+.968*t)*tau/count,h,radius(h)+.048+.018*seed-inset)
      }
      tower.loft(row===0?0x978469:shades[Math.floor((seed+1)*2.99)],
        [[.018,.032],[.079,0],[.921,0],[.982,.032]].map(([dy,d])=>
          [0,.5,1].map(t=>face(t,dy,d))))
    }
    if (j) turn(gold,0,0,0,[[r0+.02,y+.2],[r0+.09,y+.24],[r0+.09,y+.3],[r0,y+.34]],120)
    // Eight tall windows, one for each phase of the moon.
    for (let k=0; k<8; k++) {
      const t = k*bay, door = !j && !k
      const w = door ? 1.02 : half[j], sill = door ? .56 : 1.12, h = door ? 2.55 : [2.72,2.72,2.86][j]
      // The upright frame stands clear of the leaning wall at its foot.
      const R = radius(y+sill)+.1
      const at = (u,v,d=0) => { const q=on(t,y+sill+v,R+d); return [q[0]+u*cos(t),q[1],q[2]-u*sin(t)] }
      panes.add(at(0,0,.02),w,h,t)
      const step = pi/9, vault = archStone(w,w+.27,step,.62,.02,3)
      for (let i=0; i<9; i++) piece(i===4 ? gold : i%2 ? marble : sand,vault,...at(0,h,-.1),(i+.5)*step,1,t)
      for (const side of [-1,1]) {
        box(marble,...at(side*(w+.135),h/2,-.1),.27,h,.62,0,t)
        box(gold,...at(side*(w+.135),h-.05,-.08),.34,.09,.68,0,t)
        box(sand,...at(side*(w+.135),.12,-.08),.33,.24,.68,0,t)
        box(teal,...at(side*(w+.135),h/2,.215),.1,h-.7,.02,0,t)
        for (let i=0; i<3; i++) ball(gold,...at(side*(w+.135),h*(.28+.22*i),.23),.035,.035,.02,0,t)
      }
      // Gilt bead and slim tracery. The upper light carries a small moon.
      const bead = new T.TorusGeometry(w-.02,.026,8,40,pi)
      piece(gold,bead,...at(0,h,.05),0,1,t)
      for (const side of [-1,1]) rod(gold,.026,at(side*(w-.02),0,.05),at(side*(w-.02),h,.05))
      if (!door) {
        box(marble,...at(0,-.1,.04),2*w+.86,.2,.66,0,t)
        box(gold,...at(0,-.225,.02),2*w+.7,.05,.56,0,t)
        // Consoles in the shape of breaking waves hold up the sill.
        for (const side of [-1,1]) piece(teal,side>0 ? wave : curl,...at(side*(w-.02),-.72,.02),0,.75,t)
        const [a,,b] = at(0,0,.2)
        piece(gold,large,a,y+sill+h+w+.42,b,0,1,t)
      } else {
        // A low gilded gate stands before the glazed door.
        for (let i=-4; i<=4; i++) {
          const u = i*.2, top = 1.02+.2*Math.abs(i)/4
          rod(gold,.021,at(u,0,.13),at(u,top,.13))
          ball(gold,...at(u,top+.05,.13),.036,.07,.036)
        }
        for (const v of [.12,.82]) rod(gold,.028,at(-.98,v,.13),at(.98,v,.13))
        piece(moonlight,casting(phase(T,.2,.5),.05,.006),...at(-.04,.48,.16),0,1,t)
        for (const side of [-1,1]) piece(teal,side>0 ? wave : curl,...at(side*.5,.16,.14),0,.62,t)
        // Hood with a dentil course and a crescent.
        box(marble,...at(0,h+w+.42,.1),3.3,.2,1,0,t)
        for (let i=-9; i<=9; i++) box(marble,...at(i*.165,h+w+.26,.48),.1,.12,.14,0,t)
        box(teal,...at(0,h+w+.55,.1),3.42,.06,1.1,0,t)
        box(gold,...at(0,h+w+.6,.1),3.48,.04,1.14,0,t)
      }
      // A chain of stars falls between the windows.
      const q = t+bay/2
      for (let i=0; i<4; i++) {
        const v = y+2.35+i*.8, d = radius(v)+.035
        piece(i%2 ? azure : gold,i===3 ? large : small,...on(q,v,d),0,i===3 ? 1.3 : 1.1,q)
        if (i<3) ball(gold,...on(q,v+.4,radius(v+.4)+.02),.03,.03,.02,0,q)
      }
    }

    // Enamel surf runs around the tower under each gallery.
    const band = y+5.72, R = radius(band)
    turn(lapis,0,0,0,[[R,band-.06],[R+.07,band-.06],[R+.07,band+.62],[R-.05,band+.62]],120)
    for (const v of [-.06,.62]) rim(gold,0,band+v,0,R+.07,.032)
    const n = [36,32,26][j]
    for (let i=0; i<n; i++) {
      const t = i*tau/n
      piece(gold,gilt,...on(t,band+.02,R+.11),0,.86,t)
      piece(i%2 ? teal : azure,wave,...on(t,band+.01,R+.15),0,.76,t)
      ball(pearl,...on(t+.45*tau/n,band+.47,R+.1),.04,.04,.03,0,t)
    }

    // Gallery on carved consoles. A line of light runs beneath each of the three.
    const shelf = r1+.94
    turn(marble,0,0,0,[[r1,crown-.62],[r1+.16,crown-.6],[r1+.2,crown-.5],[r1+.2,crown-.42],[r1+.05,crown-.36]],120)
    turn(sand,0,0,0,[[r1-.02,crown-.2],[shelf-.16,crown-.2],[shelf-.06,crown-.14],[shelf-.02,crown-.04],[shelf+.05,crown],[shelf+.05,crown+.09],[shelf,crown+.12],[r1-.4,crown+.12]],128)
    rim(gold,0,crown+.045,0,shelf+.05,.03)
    rim(moonlight,0,crown-.235,0,shelf-.2,.045)
    const corbel = new T.Shape()
    corbel.moveTo(0,0)
    corbel.lineTo(.68,0)
    corbel.bezierCurveTo(.76,-.16,.6,-.24,.52,-.16)
    corbel.bezierCurveTo(.44,-.3,.2,-.26,.14,-.62)
    corbel.lineTo(0,-.72)
    corbel.closePath()
    const console_ = cast(corbel,.17,.02), m = [28,26,22][j]
    ring(0,crown-.2,0,r1-.02,m,(u,v,w,t) => {
      piece(marble,console_,u,v,w,0,1,t-pi/2)
      ball(gold,...on(t,v-.13,r1+.61),.045,.045,.1,0,t)
    })
    ring(0,crown-.1,0,shelf+.01,Math.round(shelf*22),dentil(marble,.09))
    const posts = 8, rail = shelf-.1
    ring(0,crown+.12,0,rail,posts*7,(u,v,w,t) => baluster(marble,1.42)(u,v,w))
    turn(marble,0,0,0,[[rail-.09,crown+.86],[rail+.09,crown+.86],[rail+.12,crown+.91],[rail+.09,crown+.98],[rail-.09,crown+.98],[rail-.12,crown+.91],[rail-.09,crown+.86]],120)
    rim(gold,0,crown+.985,0,rail,.028)
    for (let i=0; i<posts; i++) {
      const t = (i+.5)*tau/posts, q = on(t,0,rail)
      box(marble,q[0],crown+.6,q[2],.26,.98,.26,0,t)
      box(gold,q[0],crown+1.1,q[2],.32,.05,.32,0,t)
      ball(moonlight,q[0],crown+1.27,q[2],.13,.13,.13)
      rim(gold,q[0],crown+1.27,q[2],.15,.014)
    }
  }

  // Lantern room: a fluted enamel drum, a stepped lens and slender gilt bars.
  const top = foot+3*storey
  turn(marble,0,0,0,[[2.62,top+.1],[2.62,top+.22],[2.5,top+.27],[2.42,top+.3]],96)
  turn(lapis,0,0,0,[[2.38,top+.28],[2.32,top+.84]],96)
  ring(0,top+.56,0,2.36,24,(u,v,w,t) => piece(t<.14 ? pearl : gold,small,u,v,w,0,1,t))
  turn(gold,0,0,0,[[2.32,top+.82],[2.46,top+.86],[2.48,top+.93],[2.3,top+.97],[2,top+.97]],96)
  // Fresnel steps: prisms lean towards a bull's eye at the height of the lamp.
  for (let i=-8; i<=8; i++) {
    const y = 25.86+i*.172, lean = .045*Math.sign(i)
    if (i) turn(i%2 ? moonlight : 0xc4e6e8,0,y,0,[[1.89,-.075],[1.97-lean*.6,-.03-lean],[1.97-lean*.6,.03-lean],[1.89,.075]],64)
  }
  for (let i=0; i<8; i++) {
    const t = i*bay
    piece(gold,new T.TorusGeometry(.34,.035,10,40),...on(t,25.86,1.97),0,1,t)
    ball(moonlight,...on(t,25.86,1.9),.32,.32,.14,0,t)
  }
  for (let i=0; i<16; i++) {
    const t = i*pi/8
    rod(gold,.042,on(t,24.24,2.2),on(t,27.3,2.2))
    const u = t+pi/16
    // Small pointed arches link the bars under the cornice.
    for (const side of [-1,1]) rod(gold,.026,on(t,26.98,2.2).map((v,k) => k===1 ? v : side>0 ? v : on(u+pi/16,0,2.2)[k]),on(u,27.24,2.16))
  }
  for (const v of [24.3,27.28]) rim(gold,0,v,0,2.2,.05)
  turn(marble,0,0,0,[[2.02,27.28],[2.42,27.28],[2.5,27.36],[2.86,27.4],[2.94,27.48],[2.94,27.6],[2.86,27.66],[2.5,27.66]],96)
  ring(0,27.33,0,2.6,64,dentil(marble,.11))
  rim(gold,0,27.55,0,2.95,.034)
  // An ogee cap in enamel, ribbed in gold.
  const cap = [[2.82,27.64],[2.78,27.84],[2.52,28.16],[2.06,28.5],[1.5,28.78],[1,29.02],[.68,29.26],[.5,29.54]]
  turn(teal,0,0,0,cap,96)
  for (let i=0; i<16; i++) {
    const t = i*pi/8
    for (let k=1; k<cap.length; k++) rod(gold,.034,on(t,cap[k-1][1]+.01,cap[k-1][0]+.01),on(t,cap[k][1]+.01,cap[k][0]+.01))
  }
  turn(gold,0,0,0,[[.5,29.5],[.6,29.55],[.6,29.62],[.42,29.68],[.16,29.8],[.1,29.98],[.07,30]],40)
  rod(iron,.05,[0,29.9,0],[0,32,0])
  ball(gold,0,32.05,0,.117,.181,.117)
  for (const v of [30,31.87]) rim(gold,0,v,0,.091,.026)

  // Nautilus lamps on either side of the door, each set in a bronze collar.
  for (const side of [-1,1]) {
    const t = side*lampAngle, [u,,w] = on(t,0,lampRadius)
    turn(marble,u,1.6,w,[[0,0],[.68,0],[.68,.14],[.6,.18],[.54,.24],[.44,.62],[.5,.74],[.58,.8],[.58,.88],[0,.88]],48)
    rim(gold,u,2.41,w,.59,.022)
    rim(teal,u,1.84,w,.565,.03)
    // The mouth turns outwards and a little towards the path.
    const f = t-side*.75, shell = make((a,b,d) => p(u+a*cos(f)+d*sin(f),3.06+b,w-a*sin(f)+d*cos(f)))
    const turns = 2.6, grow = Math.log(3)/tau
    const section = (q,scale=1) => {
      const rho = .58*Math.exp(-grow*q), a = 1.95+q, c = [side*rho*cos(a),rho*sin(a)], r = .56*rho*scale
      return Array.from({length:37},(_,j) => {
        const b = (j%36)*pi/18
        return [c[0]+side*r*cos(b)*cos(a),c[1]+r*cos(b)*sin(a),.86*r*sin(b)]
      })
    }
    const rows = Array.from({length:161},(_,i) => section(i/160*turns*tau))
    // Tiger stripes fade towards the mouth, as on a living shell.
    shell.loft((i,j) => i>26 && i%9<4 && (j<14 || j>23) ? bronze : pearl,rows)
    // The mouth folds inwards around the light.
    shell.loft(gold,[section(0),section(-.03,1.07),section(-.05,1),section(-.01,.9)])
    shell.loft(blush,[section(-.01,.9),section(.25,.86),section(.5,.7)])
    shell.ball(moonlight,side*-.17,.54,0,.2,.2,.2)
    turn(bronze,u,2.48,w,[[0,0],[.36,0],[.4,.04],[.34,.09],[.3,.16],[.33,.22],[.3,.24],[.24,.2],[0,.12]],48)
    shell.finish()
  }

  // Tide, moon and star. Each ring leans its own way and turns at its own pace.
  const rings = [4.72,4.24,3.78].map((R,k) => {
    const part = make((u,v,w) => p(u,25.84+v,w))
    part.turn(k===1 ? pearl : lapis,0,0,0,[[R-.045,-.13],[R+.045,-.13],[R+.045,.13],[R-.045,.13],[R-.045,-.13]],160)
    for (const v of [-.14,.14]) for (const d of [-.045,.045]) part.rim(gold,0,v,0,R+d,.026)
    if (k===0) for (let i=0; i<44; i++) {
      const t = i*tau/44
      part.piece(i%2 ? teal : azure,wave,...on(t,.15,R),0,.8,t)
    }
    if (k===1) for (let i=0; i<24; i++) {
      const t = i*tau/24
      if (i%3) part.ball(gold,...on(t,0,R+.06),.05,.05,.03,0,t)
      else {
        part.ball(moonlight,...on(t,0,R),.24,.24,.24)
        part.piece(gold,new T.TorusGeometry(.29,.024,8,32),...on(t,0,R),0,1,t)
      }
    }
    if (k===2) for (let i=0; i<24; i++) {
      const t = i*tau/24
      part.piece(gold,i%4 ? small : large,...on(t,i%4 ? 0 : .3,R+(i%4 ? .06 : 0)),0,i%4 ? 1 : 1.5,t)
    }
    const mesh = part.finish()
    mesh.rotation.z = [.27,-.31,.2][k]
    return mesh
  })
  const mesh = tower.finish()
  const glass = panes.finish({clock,twilight})
  glass.position.set(...p(0,0,0))
  glass.rotation.y = yaw
  glass.name = name
  scene.add(glass)
  function pose() {
    const t = clock.value
    rings.forEach((ring,k) => { ring.rotation.y = yaw+[.4,2.2,4.1][k]+t*[.05,-.075,.11][k] })
  }
  pose()
  mesh.onBeforeRender = pose
}
const lampAngle = .66, lampRadius = 6.02

// Overlapping wave scales of sea glass between strips of lead.
function glazing(T) {
  const position = [], normal = [], pane = [], index = []
  return {
    add(at,w,h,yaw) {
      const s = sin(yaw), c = cos(yaw), base = position.length/3
      const outline = [[0,h/2],[-w,0],[w,0],...Array.from({length:29},(_,i) => [w*cos(i*pi/28),h+w*sin(i*pi/28)]),[-w,0]]
      for (const [u,v] of outline) {
        position.push(at[0]+u*c,at[1]+v,at[2]-u*s)
        normal.push(s,0,c)
        pane.push(u,v,w,h)
      }
      for (let i=1; i<outline.length-1; i++) index.push(base,base+i,base+i+1)
    },
    finish({clock,twilight}) {
      const g = new T.BufferGeometry()
      for (const [key,data,n] of [['position',position,3],['normal',normal,3],['pane',pane,4]])
        g.setAttribute(key,new T.Float32BufferAttribute(data,n))
      g.setIndex(index)
      return new T.Mesh(g,new T.ShaderMaterial({
        uniforms:{t:clock,dusk:twilight},
        vertexShader:`attribute vec4 pane; varying vec4 cell; varying vec3 ray, N; varying float high;
          void main(){
            cell=pane; high=position.y; N=mat3(modelMatrix)*normal;
            vec4 w=modelMatrix*vec4(position,1.); ray=w.xyz-cameraPosition;
            gl_Position=projectionMatrix*viewMatrix*w;
          }`,
        fragmentShader:`varying vec4 cell; varying vec3 ray, N; varying float high; uniform float t,dusk;
          float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
          float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y); }
          void main(){
            vec2 p=cell.xy; float w=cell.z,h=cell.w;
            float edge=p.y<h ? min(w-abs(p.x),p.y) : w-length(p-vec2(0.,h));
            // Lower rows of scales lie in front of the rows above them.
            const float R=.25; float row=floor(p.y/(.5*R)), r=2.; vec2 id=vec2(0.);
            for(int i=1;i>=0;i--){
              float k=row-float(i), off=.5*mod(k,2.), n=floor(p.x/(2.*R)-off+.5);
              float d=length(p-vec2((n+off)*2.*R,k*.5*R))/R;
              if(d<1. && r>1.){ r=d; id=vec2(n,k); }
            }
            float wide=fwidth(p.x)/R, lead=smoothstep(.93-wide,.95,r)+smoothstep(.035+wide*R,.03,edge);
            lead+=smoothstep(.045+wide,.03,abs(r-.52))*.75;
            float pick=hash(id+7.);
            vec3 tint=mix(vec3(.03,.27,.36),vec3(.10,.55,.57),pick);
            tint=mix(tint,vec3(.55,.82,.76),step(.8,pick));
            tint=mix(tint,vec3(.95,.55,.16),step(.93,pick));
            tint*=.78+.4*noise(p*14.+id*3.)+.2*(1.-r);
            vec3 n=normalize(N), d=normalize(ray), m=reflect(d,normalize(n+.05*(noise(p*5.)-.5)));
            float sheen=.05+.7*pow(1.-abs(dot(d,n)),4.);
            vec3 sky=mix(vec3(.46,.68,.8),vec3(.72,.86,.92),smoothstep(-.1,.6,m.y));
            vec3 day=tint*.62+sky*sheen;
            // One swell takes half a minute from the door to the lamp.
            float swell=exp(-pow((high+3.-34.*fract(t*.031))/3.4,2.));
            vec3 lit=tint*mix(vec3(1.,.8,.5),vec3(.8,1.15,1.1),swell)*(1.05+1.5*swell)+vec3(.2,.12,.04);
            vec3 c=mix(day,lit,dusk);
            c=mix(c,mix(vec3(.16,.12,.07),vec3(.035,.03,.03),dusk),clamp(lead,0.,1.));
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }))
    },
  }
}

// Broken rock with flat facets, for the foot of the sea wall.
export function boulders({T,scene,cityLight,twilight}) {
  const part = sculptor({T,scene,p:(x,y,z) => [x,y,z],a:0,name:'三環燈塔',cityLight,twilight})
  let seed = 77
  const shapes = Array.from({length:7},() => {
    const g = new T.IcosahedronGeometry(1,2), {position} = g.attributes, v = new T.Vector3()
    const cuts = Array.from({length:9},() => {
      const r = () => (seed = seed*16807%2147483647)/2147483647-.5
      return [new T.Vector3(r(),r(),r()).normalize(),.62+.22*(r()+.5)]
    })
    for (let i=0; i<position.count; i++) {
      v.fromBufferAttribute(position,i)
      for (const [n,d] of cuts) { const over=v.dot(n)-d; if (over>0) v.addScaledVector(n,-over) }
      const crack=Math.sin(8*v.x+5*v.z+2*v.y)
      v.multiplyScalar(.97+.12*crack+.06*Math.sin(v.z*13-v.y*7))
      position.setXYZ(i,v.x+.19*v.y,v.y,v.z)
    }
    g.computeVertexNormals()
    return g
  })
  return {
    rock(col,x,y,z,w,h,d,yaw,k) {
      const g = shapes[k%7].clone().scale(w,h,d)
      const wet=new T.Color(col).lerp(new T.Color(0x413d36),.58)
      part.piece(wet.getHex(),g,x,y,z,0,1,yaw)
    },
    finish: () => part.finish(),
  }
}
