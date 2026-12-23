import { casting } from './stone.js'

// The gate's white cats. The body is one smooth solid, described by a distance
// field, so every joint flows into the next like polished marble.
const pearl = 0xfffcf2, gold = 0xf0b858, teal = 0x167788, lapis = 0x204968,
  azure = 0x69dce3, blush = 0xe8a38a, bronze = 0xac6a34
const {sin, cos, abs, min, max, sqrt, PI: pi} = Math

const blend = (a,b,k) => { const h = max(k-abs(a-b),0)/k; return min(a,b)-h*h*k*.25 }
const carve = (a,b,k) => -blend(-a,b,k)
// Math.hypot is several times slower than a plain square root.
const span = (x,y,z) => sqrt(x*x+y*y+z*z)
function egg(x,y,z,a,b,c) {
  const u = x/a, v = y/b, w = z/c, k = span(u,v,w), l = span(u/a,v/b,w/c)
  return l<1e-9 ? -min(a,b,c) : k*(k-1)/l
}
// A limb with its own radius at either end.
function limb(x,y,z,A,B,r,R) {
  const u = B[0]-A[0], v = B[1]-A[1], w = B[2]-A[2]
  const t = min(1,max(0,((x-A[0])*u+(y-A[1])*v+(z-A[2])*w)/(u*u+v*v+w*w)))
  return span(x-A[0]-u*t,y-A[1]-v*t,z-A[2]-w*t)-r-(R-r)*t
}
// The tail leaves the back, sweeps around one flank and rests across the paws.
const bends = [[0,.2,-.42,.115],[.2,.13,-.58,.112],[.42,.105,-.5,.108],[.585,.1,-.28,.105],[.655,.098,0,.1],
  [.62,.095,.27,.095],[.5,.092,.5,.09],[.31,.09,.64,.084],[.1,.088,.69,.076],[-.08,.1,.675,.06],[-.17,.14,.65,.03]]
const tail = Array.from({length:31},(_,i) => {
  const t = i/3, k = min(9,Math.floor(t)), f = t-k, at = j => bends[min(10,max(0,j))]
  return bends[0].map((_,m) => {
    const [a,b,c,d] = [k-1,k,k+1,k+2].map(j => at(j)[m])
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
  })
})
const inner = (x,y,z) => limb(x,y,(z-.175)*1.5,[.205,1.86,0],[.282,2.13,.01],.082,.012)

function tailed(d,X,y,z) {
  if (y<.45 && z<.95) {
    let q = 9
    for (let i=1; i<tail.length; i++) q = min(q,limb(X,y,z,tail[i-1],tail[i],tail[i-1][3],tail[i][3]))
    d = blend(d,q,.035)
  }
  return d
}
function body(X,y,z) {
  const x = abs(X)
  let d = egg(x,y-.42,z+.16,.41,.42,.45)
  d = blend(d,limb(x,y,z,[0,.55,-.15],[0,1.14,.05],.38,.225),.22)
  d = blend(d,egg(x,y-.96,z-.17,.215,.3,.185),.14)
  d = blend(d,limb(x,y,z,[0,1.14,.05],[0,1.5,.1],.215,.175),.14)
  d = blend(d,egg(x-.17,y-.97,z-.09,.13,.26,.18),.1)
  // Haunches lie against the flank with a crisp fold between.
  d = blend(d,egg(x-.285,y-.36,z-.02,.185,.315,.35),.055)
  d = blend(d,limb(x,y,z,[.33,.085,.08],[.325,.07,.46],.09,.082),.045)
  d = blend(d,limb(x,y,z,[.165,.86,.18],[.13,.17,.385],.115,.068),.075)
  d = blend(d,egg(x-.13,y-.068,z-.455,.088,.07,.13),.04)
  if (y<.2 && z>.4) for (const [cx,cz,s] of [[.13,.55,1],[.325,.5,.94]]) for (const u of [-1.5,-.5,.5,1.5])
    d = blend(d,span(x-cx-u*.041*s,(y-.047)*.9,z-cz+.012*u*u)-.032*s,.014)
  if (y<1.15) return tailed(d,X,y,z)
  // Head: a broad brow, full cheeks and a short muzzle.
  let h = egg(x,y-1.7,z-.13,.325,.285,.3)
  h = blend(h,egg(x-.16,y-1.615,z-.235,.165,.14,.16),.1)
  h = blend(h,limb(x,y,z,[0,1.79,.33],[0,1.635,.455],.055,.034),.09)
  h = blend(h,egg(x-.058,y-1.575,z-.415,.075,.057,.07),.045)
  h = blend(h,egg(x,y-1.51,z-.375,.07,.045,.06),.05)
  h = carve(h,egg(x-.143,y-1.7,z-.44,.082,.05,.075),.04)
  if (y>1.65) {
    const ear = limb(x,y,(z-.09)*1.75,[.2,1.84,0],[.292,2.215,.01],.135,.008)*.72
    h = blend(h,carve(ear,inner(x,y,z),.02),.05)
  }
  d = blend(d,h,.085)
  return d
}
function slope(x,y,z,d=body(x,y,z)) {
  const e = .002, u = body(x+e,y,z)-d, v = body(x,y+e,z)-d, w = body(x,y,z+e)-d, l = span(u,v,w) || 1
  return [u/l,v/l,w/l]
}

// Surface nets: one vertex in each cell the surface crosses, one quad across
// each crossed edge. Blocks far from the surface are skipped.
let cached
function carveBody(T) {
  if (cached) return cached
  const step = .021, block = 8, low = [-.52,-.03,-.76], n = [72,112,80], [w,h] = [n[0]+1,n[1]+1]
  const field = new Float32Array(w*h*(n[2]+1)).fill(1), at = (i,j,k) => i+w*(j+h*k)
  const reach = block*step*.5*sqrt(3)*1.35
  for (let k=0; k<n[2]; k+=block) for (let j=0; j<n[1]; j+=block) for (let i=0; i<n[0]; i+=block) {
    const mid = body(low[0]+(i+block/2)*step,low[1]+(j+block/2)*step,low[2]+(k+block/2)*step)
    const far = abs(mid)>reach
    for (let c=k; c<=k+block; c++) for (let b=j; b<=j+block; b++) for (let a=i; a<=i+block; a++) {
      const q = at(a,b,c)
      if (!far) { if (abs(field[q])>=1) field[q] = body(low[0]+a*step,low[1]+b*step,low[2]+c*step) }
      else if (field[q]===1) field[q] = mid>0 ? 1.01 : -1.01
    }
  }
  const position = [], normal = [], cell = new Int32Array(field.length).fill(-1)
  for (let k=0; k<n[2]; k++) for (let j=0; j<n[1]; j++) for (let i=0; i<n[0]; i++) {
    let sum = [0,0,0], count = 0
    for (let axis=0; axis<3; axis++) for (let c=0; c<4; c++) {
      const o = [0,0,0]
      o[(axis+1)%3] = c&1
      o[(axis+2)%3] = c>>1
      const q = at(i+o[0],j+o[1],k+o[2]), a = field[q]
      const b = field[q+[1,w,w*h][axis]]
      if (a<0===b<0) continue
      o[axis] = a/(a-b)
      sum = sum.map((v,m) => v+o[m])
      count++
    }
    if (!count) continue
    const P = [i,j,k].map((v,m) => low[m]+(v+sum[m]/count)*step)
    // Settle exactly onto the surface.
    const D = body(...P), N = slope(...P,D), d = max(-step,min(step,D))
    cell[at(i,j,k)] = position.length/3
    position.push(...P.map((v,m) => v-N[m]*d))
    normal.push(...N)
  }
  const parts = {fur:[],ear:[]}
  // Cut triangles along the edge of the ear, so the pink ends in a clean line.
  const pink = m => position[3*m+1]>1.8 ? inner(abs(position[3*m]),position[3*m+1],position[3*m+2])-.006 : 1
  const cuts = new Map()
  function cut(a,b) {
    const key = a<b ? a+'/'+b : b+'/'+a
    if (!cuts.has(key)) {
      const u = pink(a), t = u/(u-pink(b))
      cuts.set(key,position.length/3)
      for (const list of [position,normal]) list.push(...[0,1,2].map(m => list[3*a+m]*(1-t)+list[3*b+m]*t))
    }
    return cuts.get(key)
  }
  function trim(t) {
    const inside = t.map(m => pink(m)<0), n = inside.filter(Boolean).length
    if (n===0 || n===3) return (n ? parts.ear : parts.fur).push(...t)
    const k = inside.indexOf(n===1), [a,b,c] = [t[k],t[(k+1)%3],t[(k+2)%3]], p = cut(a,b), q = cut(a,c)
    ;(n===1 ? parts.ear : parts.fur).push(a,p,q)
    ;(n===1 ? parts.fur : parts.ear).push(p,b,c,p,c,q)
  }
  for (let k=1; k<n[2]; k++) for (let j=1; j<n[1]; j++) for (let i=1; i<n[0]; i++) {
    const q = at(i,j,k), a = field[q]
    for (let axis=0; axis<3; axis++) {
      const s = [1,w,w*h], b = field[q+s[axis]]
      if (a<0===b<0) continue
      const u = s[(axis+1)%3], v = s[(axis+2)%3]
      const c = [q-u-v,q-v,q,q-u].map(m => cell[m])
      if (c.some(m => m<0)) continue
      const order = a<0 ? [[0,1,2],[0,2,3]] : [[0,2,1],[0,3,2]]
      for (const t of order) trim(t.map(m => c[m]))
    }
  }
  return cached = {position,normal,parts}
}

function onto(P,lift=0) {
  for (let i=0; i<7; i++) {
    const D = body(...P), N = slope(...P,D), d = D-lift
    P = P.map((v,m) => v-N[m]*d)
  }
  return P
}

export function whiteCat(T,part,side) {
  const {piece,ball,rod,cone} = part
  const {position,normal,parts} = carveBody(T)
  // The second cat is the mirror image of the first.
  const flip = data => side>0 ? data : data.map((v,i) => i%3 ? v : -v)
  for (const [col,faces] of [[pearl,parts.fur],[blush,parts.ear]]) {
    const map = new Map(), pos = [], nor = [], P = flip(position), N = flip(normal)
    const index = faces.map(i => {
      if (!map.has(i)) {
        map.set(i,pos.length/3)
        pos.push(...P.slice(3*i,3*i+3))
        nor.push(...N.slice(3*i,3*i+3))
      }
      return map.get(i)
    })
    if (side<0) for (let i=0; i<index.length; i+=3) [index[i],index[i+1]] = [index[i+1],index[i]]
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
    g.setIndex(index)
    piece(col,g,0,0,0)
  }
  // Wire laid into the surface.
  const wire = (col,points,r,closed=false,lift=.002) => {
    const curve = new T.CatmullRomCurve3(points.map(v => {
      const [x,y,z] = onto(v,lift)
      return new T.Vector3(side*x,y,z)
    }),closed)
    piece(col,new T.TubeGeometry(curve,points.length*4,r,8,closed),0,0,0)
  }
  const range = (n,f) => Array.from({length:n},(_,i) => f(i/(n-1)))

  for (const s of [-1,1]) {
    // Glass eyes under heavy lids, rimmed in gold.
    ball(azure,s*.144,1.7,.371,.084,.05,.046,0,s*.3)
    ball(lapis,s*.147,1.7,.406,.013,.04,.012,0,s*.3)
    ball(pearl,s*.128,1.718,.413,.01,.01,.006)
    wire(gold,range(25,t => {
      const a = t*2*pi*24/25, u = cos(a), v = sin(a)
      return [s*(.146+.086*u),1.7+.046*v*(1-.25*u)+.018*u,.41]
    }),.0055,true)
    wire(bronze,range(9,t => [s*(.004+.085*t),1.553-.028*sin(pi*t)+.018*t*t,.48-.05*t]),.0035)
    for (let i=0; i<3; i++) rod(gold,.0028,onto([s*.09,1.585-.018*i,.46]).map((v,m) => m ? v : side*v),
      [side*s*.44,1.63-.065*i,.45-.03*i])
    // A wave curls over each haunch, and a smaller one over the shoulder.
    const curl = (cx,cy,R,turns,start) => range(90,t => {
      const a = start+turns*2*pi*t, r = R*(1-t)**.85+.008
      return [s*.42,cy+r*sin(a),cx+r*cos(a)]
    })
    wire(gold,curl(.03,.42,.16,1.8,2.6),.0085)
    wire(gold,curl(.08,.98,.09,1.5,2.9),.0065)
    ball(gold,...onto([s*.42,.42,.03]).map((v,m) => m ? v : side*v),.018,.018,.018)
  }
  ball(blush,0,1.618,.482,.03,.021,.018)
  wire(bronze,[[0,1.6,.5],[0,1.58,.5],[0,1.553,.5]],.0035)
  // A new moon and one star on the brow.
  wire(gold,range(17,t => { const a = pi*(.06+.88*t); return [.05*cos(a),1.88+.05*sin(a),.4] }),.007)
  for (const [x,y,r] of [[0,1.885,.013]]) ball(gold,...onto([x,y,.4]),r,r,r*.7)
  // Bracelets on the forelegs and three rings near the end of the tail.
  for (const s of [-1,1]) for (const y of [.215,.25]) wire(gold,range(20,t => {
    const a = t*2*pi*19/20
    return [s*.135+.085*cos(a),y,.375+.085*sin(a)]
  }),.007,true)

  // The collar follows the neck, low in front.
  const around = (y,drop) => range(37,t => {
    const a = t*2*pi*36/37
    return [.3*sin(a),y-drop*cos(a),.08+.3*cos(a)]
  })
  wire(teal,around(1.29,.075),.021,true,.006)
  for (const y of [1.262,1.318]) wire(gold,around(y,.075),.009,true,.008)
  for (let i=0; i<18; i++) {
    const a = (i+.5)*pi/9, q = onto([.3*sin(a),1.29-.075*cos(a),.08+.3*cos(a)],.026)
    ball(i%3 ? gold : azure,side*q[0],q[1],q[2],.011,.011,.011)
  }
  // A crescent pendant holds one drop of sea glass.
  const [,py,pz] = onto([0,1.13,.45],.022), moon = new T.Shape()
  moon.absarc(0,0,.085,-pi*1.15,pi*.15,false)
  moon.absarc(0,.03,.066,pi*.02,-pi*1.02,true)
  moon.closePath()
  rod(gold,.007,[0,py+.03,pz+.004],[0,1.2,pz-.02])
  piece(gold,casting(moon,.026,.005),0,py-.02,pz+.01)
  ball(azure,0,py-.005,pz+.012,.036,.044,.024)
}
