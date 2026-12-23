import {workshop} from '../materials/workshop.js'
// Landmark stonework, cast metal and enamel in one mesh per site. Each vertex
// carries its own roughness and metalness, so gold leaf can sit on limestone.
const tau = Math.PI*2

// [roughness, metalness] by palette colour. A negative metalness is lit within.
const finishes = new Map([
  [0xf0b858,[.25,.78]], [0xac6a34,[.34,.74]], [0x173849,[.42,.72]],
  [0x167788,[.17,0]], [0x204968,[.19,0]], [0x69dce3,[.09,0]],
  [0xfff7e4,[.44,0]], [0xfffcf2,[.27,0]], [0xd5b790,[.78,0]], [0xedd4ac,[.7,0]],
  [0xfff1d2,[.4,-1]], [0xc95c3c,[.58,0]], [0xe8a38a,[.4,0]], [0xc4e6e8,[.24,0]],
])
const masonry = new Set([0xfff7e4,0xd5b790,0xedd4ac])

function material(T,cityLight,twilight,light) {
  const mat = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  // The glow's position is written into the shader, so each needs its own program.
  mat.customProgramCacheKey = () => ['landmark',!!cityLight,light].join()
  mat.onBeforeCompile = sh => {
    sh.uniforms.evening = twilight
    sh.vertexShader = `attribute vec4 finish;
      varying vec4 cut;
      varying vec3 site;
    ` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      cut=finish;
      site=(modelMatrix*vec4(transformed,1.)).xyz;`)
    sh.fragmentShader = `
      varying vec4 cut;
      varying vec3 site;
      uniform float evening;
      float hash3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float grainAt(vec3 p){
        vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        vec2 e=vec2(0.,1.);
        return mix(mix(mix(hash3(i),hash3(i+e.yxx),f.x),mix(hash3(i+e.xyx),hash3(i+e.yyx),f.x),f.y),
          mix(mix(hash3(i+e.xxy),hash3(i+e.yxy),f.x),mix(hash3(i+e.xyy),hash3(i+e.yyy),f.x),f.y),f.z);
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float metal=step(.5,cut.y), stone=(1.-metal)*step(.34,cut.x);
      float cloud=grainAt(site*1.3)-.5;
      float groove=0.;
      if(cut.z>-900.){
        float row=floor(cut.w/.46);
        vec2 block=vec2(cut.z/.98+.5*mod(row,2.),cut.w/.46);
        vec2 edge=min(fract(block),1.-fract(block))*vec2(.98,.46);
        float line=min(edge.x,edge.y), soft=max(.008,fwidth(cut.w));
        groove=(1.-smoothstep(.007,.007+soft,line))*min(1.,.02/soft);
        diffuseColor.rgb*=.93+.13*hash3(vec3(floor(block),3.));
      }
      float vein=1.-smoothstep(0.,.045,abs(cloud));
      diffuseColor.rgb*=1.+stone*(.2*cloud-.07*vein)-.34*groove;
      diffuseColor.rgb*=1.+metal*.16*cloud;
    `).replace('#include <roughnessmap_fragment>',
      'float roughnessFactor=clamp(cut.x+(.12*stone+.2*metal+.04)*cloud+.1*groove,.06,.95);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=max(0.,cut.y);')
      .replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance+=step(cut.y,-.01)*diffuseColor.rgb*(.3+.75*evening);
      ${light ? `totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.13,.32,.46),vec3(.46,.4,.44),step(.5,cut.y))*(.05+.8*evening)
        *exp(-.42*max(0.,distance(site,vec3(${light.map(v=>v.toFixed(2))}))-2.4));` : ''}
    `)
      .replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      // The street probe is dim. Polished pieces also see the open sky.
      reflectedLight.indirectSpecular*=mix(1.5,3.4-.6*workshopEnabled*workshopReady,metal);
    `)
    workshop(sh,`
      bool dome=finish.z< -1000.;
      craft=vec3(uv,dome?1.:0.);
    `,`
      bool enamel=cut.y==0. && cut.x>.15 && cut.x<.3;
      bool dome=craft.z>.5;
      vec2 st=craft.xy;
      float shade=0.,panel=0.;
      if(dome){
        // Sixteen panels, keyed to the existing ribs. Suppress polar streaks.
        float az=atan(st.x,st.y+.00001)*2.546479;
        float radius=length(st);
        float seam=abs(fract(az)-.5)*2.;
        float blend=smoothstep(.22,1.15,radius);
        panel=(hash3(vec3(floor(az),1.,2.))-.5)*blend;
        float run=grainAt(vec3(az*11.,radius*.72,1.))-.5;
        shade=.15*panel+blend*(.13*run-.21*smoothstep(.87,1.,seam));
      }
      vec2 sampleAt=dome?st*.68:metal>.5?st:st*1.8;
      float detail=sampleCraft(sampleAt,enamel?2.:metal>.5?1.:5.);
      if(enamel){
        diffuseColor.rgb*=1.+strength*(shade+detail*.76);
        roughnessFactor=mix(roughnessFactor,clamp(.295+.21*detail+.1*panel,.18,.48),strength);
        bump=detail*(dome?.005:.0011);
      } else if(metal>.5){
        diffuseColor.rgb*=1.+strength*.59*detail;
        roughnessFactor=clamp(roughnessFactor+strength*(.085-.32*detail),.16,.68);
        bump=detail*.0012;
      } else if(stone>.5 && cut.y>=0.){
        diffuseColor.rgb*=1.+strength*.35*detail;
        bump=detail*.0016-.012*groove;
      }
    `)
    cityLight?.apply(sh,'site',twilight)
  }
  return mat
}

// Solid castings throw shadows from their far side, which keeps lit faces clean.
export function sculptor({T,scene,p,a,name,cityLight,twilight,light,solid=false}) {
  const islands=[], position=[], uv=[], normal=[], colour=[], finish=[], index=[]
  const tint = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0,1,0)
  const V = v => new T.Vector3(...v)
  const cache = new Map()
  const once = (key,make) => { if(!cache.has(key)) cache.set(key,make()); return cache.get(key) }
  function vertex(P,N,col,u=-999,v=0) {
    tint.setHex(col)
    position.push(P.x,P.y,P.z)
    uv.push(P.x+.67*P.z,P.y-.39*P.z)
    normal.push(N.x,N.y,N.z)
    colour.push(tint.r,tint.g,tint.b)
    finish.push(...(finishes.get(col) ?? [.6,0]),u,v)
    return position.length/3-1
  }
  // Coursed blocks follow a wall or the circumference of a drum.
  function add(col,g,matrix,course) {
    const at=g.attributes, base=position.length/3, P=new T.Vector3(), N=new T.Vector3()
    // Preserve the lathe's seam before merging. Cylinder caps have their
    // own projections and must not overlap the cylindrical side.
    if(at.uv && (g.type==='LatheGeometry' || g.type==='CylinderGeometry') && col!==0xfff1d2){
      const count=g.type==='CylinderGeometry'?2*(g.parameters.radialSegments+1):at.uv.count
      if(!g.boundingBox) g.computeBoundingBox()
      const size=g.boundingBox.getSize(new T.Vector3()).multiply(new T.Vector3().setFromMatrixScale(matrix))
      if(size.x>.25 && size.y>.09) islands.push({first:base,count,w:size.x*Math.PI,h:size.y,coords:at.uv})
    }
    const nm=new T.Matrix3().getNormalMatrix(matrix)
    for(let i=0;i<at.position.count;i++) {
      P.fromBufferAttribute(at.position,i).applyMatrix4(matrix)
      N.fromBufferAttribute(at.normal,i).applyMatrix3(nm).normalize()
      const [u,v]=course ? course(P,N,at.uv?.getX(i)) : [-999,0]
      const j=vertex(P,N,col,u,v)
      if(u===-1001){
        uv[2*j]=at.position.getX(i)
        uv[2*j+1]=at.position.getZ(i)
        continue
      }
      // Keep the original lathe, torus and rod directions after merging.
      if(at.uv && (g.type==='LatheGeometry' || g.type==='CylinderGeometry' || g.type==='TorusGeometry')){
        const axial=col===0xac6a34 && g.type==='CylinderGeometry'
        uv[2*j]=at.uv.getX(i)*(axial?1:8)
        uv[2*j+1]=at.uv.getY(i)*(axial?6:1)
      }
    }
    if(g.index) for(const i of g.index.array) index.push(base+i)
    else for(let i=0;i<at.position.count;i++) index.push(base+i)
  }
  const place = (x,y,z,w,h,d,yaw=0,roll=0) =>
    m.compose(new T.Vector3(x,y,z),q.setFromEuler(new T.Euler(0,yaw,roll)),new T.Vector3(w,h,d))

  // A box with softened arrises. Shared normals across the chamfer catch the sun.
  function bevelled(w,h,d) {
    const b=Math.min(.035,.16*Math.min(w,h,d)), half=[w/2,h/2,d/2], pos=[], nor=[], idx=[]
    const corner=(axis,s)=>{
      const v=s.map((k,i)=>k*(half[i]-(i===axis ? 0 : b)))
      pos.push(...v)
      nor.push(...[0,1,2].map(i=>i===axis ? s[i] : 0))
      return pos.length/3-1
    }
    const at={}
    for(let c=0;c<8;c++) {
      const s=[c&1?1:-1,c&2?1:-1,c&4?1:-1]
      for(const k of [0,1,2]) at[c+'/'+k]=corner(k,s)
    }
    const face=(A,B,C,D)=>{
      const [i,j,k]=[A,B,C].map(n=>new T.Vector3().fromArray(pos,3*n))
      const out=j.clone().sub(i).cross(k.clone().sub(i)).dot(i.clone().add(k))>0
      idx.push(...out ? [A,B,C] : [A,C,B])
      if(D!=null) idx.push(...out ? [A,C,D] : [A,D,C])
    }
    for(let k=0;k<3;k++) {
      const e=1<<k, f=1<<(k+1)%3, g=1<<(k+2)%3
      for(const s of [0,e]) face(...[s,s+f,s+f+g,s+g].map(c=>at[c+'/'+k]))
      for(const s of [0,f]) for(const t of [0,g]) {
        const A=s+t, B=A+e, i=(k+1)%3, j=(k+2)%3
        face(at[A+'/'+i],at[B+'/'+i],at[B+'/'+j],at[A+'/'+j])
      }
    }
    for(let c=0;c<8;c++) face(at[c+'/0'],at[c+'/1'],at[c+'/2'])
    // Give bevels independent vertices to avoid interpolating across
    // unrelated lightmap islands. Keep the existing smooth edge normals.
    if(Math.min(w,h,d)>.09 && Math.max(w,h,d)>.32){
      const split=new Map()
      for(let i=36;i<idx.length;i++){
        const k=idx[i]
        if(!split.has(k)){
          split.set(k,pos.length/3)
          pos.push(pos[3*k],pos[3*k+1],pos[3*k+2])
          nor.push(nor[3*k],nor[3*k+1],nor[3*k+2])
        }
        idx[i]=split.get(k)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
    g.setIndex(idx)
    return g
  }
  function box(col,x,y,z,w,h,d,roll=0,yaw=0) {
    const c=Math.cos(yaw), s=Math.sin(yaw)
    const wall=masonry.has(col) && h>1.2 && Math.max(w,d)>1.2 && !roll
    const first=position.length/3
    if(Math.max(w,h,d)>.32 && col!==0xfff1d2) for(let side=0;side<6;side++){
      const axis=side>>1
      islands.push({first,side,axis,w:axis===0?d:w,h:axis===1?d:h})
    }
    const block=bevelled(w,h,d)
    if(masonry.has(col)){
      const p=block.attributes.position, wear=Math.min(.022,.057*Math.min(w,h,d))
      for(let i=0;i<p.count;i++){
        const s=(p.getX(i)>0?1:0)+(p.getY(i)>0?2:0)+(p.getZ(i)>0?4:0)
        p.setXYZ(i,p.getX(i)+wear*Math.sin(x*31+y+s*7),p.getY(i)+wear*Math.sin(z*15+x+s*5),p.getZ(i)+wear*Math.cos(y*16+z+s*3))
      }
    }
    add(col,block,place(x,y,z,1,1,1,yaw,roll),wall && ((P,N)=>{
      const along=Math.abs(N.x*c-N.z*s)>.7 ? P.x*s+P.z*c : P.x*c-P.z*s
      return Math.abs(N.y)>.7 ? [-999,0] : [along,P.y]
    }))
  }
  // Place a finished casting, turned within the upright plane.
  function piece(col,g,x,y,z,roll=0,s=1,yaw=0) {
    add(col,g,place(x,y,z,s,s,s,yaw,roll))
  }
  const sides = r => r<.05 ? 8 : r<.12 ? 12 : r<.4 ? 24 : r<1.3 ? 48 : 96
  const drum = r => (P,N,u) => Math.abs(N.y)>.7 ? [-999,0] : [u*Math.round(tau*r/.98)*.98,P.y]
  function cyl(col,x,y,z,r,h) {
    const n=sides(r), g=once('c'+n,()=>new T.CylinderGeometry(1,1,1,n))
    add(col,g,place(x,y,z,r,h,r),masonry.has(col) && r>1.3 && h>1.2 && drum(r))
  }
  function ball(col,x,y,z,rx,ry,rz,roll=0,yaw=0) {
    const r=Math.max(rx,ry,rz), n=r<.1 ? 10 : r<.35 ? 18 : r<.8 ? 32 : 56
    add(col,once('s'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.65))),place(x,y,z,rx,ry,rz,yaw,roll))
  }
  function rod(col,r,start,end) {
    const A=V(start), B=V(end), n=sides(r), g=once('c'+n,()=>new T.CylinderGeometry(1,1,1,n))
    q.setFromUnitVectors(up,B.clone().sub(A).normalize())
    add(col,g,m.compose(A.clone().lerp(B,.5),q,new T.Vector3(r,A.distanceTo(B),r)))
  }
  function rim(col,x,y,z,r,wire,vertical=false) {
    const g=once(['t',r,wire],()=>new T.TorusGeometry(r,wire,10,r<.4 ? 28 : r<1.5 ? 56 : 120))
    q.setFromEuler(new T.Euler(vertical ? 0 : Math.PI/2,0,0))
    add(col,g,m.compose(new T.Vector3(x,y,z),q,new T.Vector3(1,1,1)))
  }
  function cone(col,x,y,z,r,h) {
    const n=sides(r*1.5)
    add(col,once('k'+n,()=>new T.ConeGeometry(1,1,n)),place(x,y,z,r,h,r))
  }
  function turn(col,x,y,z,points,n=96,yaw=0,dome=false) {
    const g=once(['l',n,...points.flat()],()=>new T.LatheGeometry(points.map(v=>new T.Vector2(...v)),n))
    const r=Math.max(...points.map(v=>v[0])), h=points.at(-1)[1]-points[0][1]
    add(col,g,place(x,y,z,1,1,1,yaw),dome ? ()=>[-1001,0] : masonry.has(col) && r>2 && h>2 && drum(r))
  }
  function tri(col,A,B,C) {
    const [i,j,k]=[A,B,C].map(V), N=k.clone().sub(j).cross(i.clone().sub(j)).normalize()
    const edge=j.clone().sub(i), w=edge.length()
    const u=k.clone().sub(i).dot(edge.normalize())
    const h=k.clone().sub(i).cross(edge).length()
    if(w*h>.25) islands.push({first:position.length/3,w:Math.max(u,w)-Math.min(u,0),h,triangle:[w,u]})
    for(const P of [i,j,k]) index.push(vertex(P,N,col))
  }
  function quad(col,A,B,C,D) {
    tri(col,A,B,C)
    tri(col,C,D,A)
  }
  // Skin a grid of points with shared normals. A row that ends where it
  // starts is a closed section. Colour may vary with the row and column.
  function loft(col,rows) {
    const last=rows.length-1, n=rows[0].length-1
    const closed=V(rows[0][0]).distanceTo(V(rows[0][n]))<1e-6
    // Each loft is a single strip even though adjacent quads have split
    // vertices. Chart the whole strip, including curved flutes and pool rims.
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
    let w=0,h=0
    const mid=rows[last>>1]
    for(let j=1;j<=n;j++) w+=distance(mid[j],mid[j-1])
    for(let i=1;i<=last;i++) h+=distance(rows[i][0],rows[i-1][0])
    if(w*h>.15 && col!==0xfff1d2) islands.push({first:position.length/3,w,h,cols:n,rows:last})
    const normals=rows.map((row,i)=>row.map((_,j)=>{
      const along=V(rows[Math.min(last,i+1)][j]).sub(V(rows[Math.max(0,i-1)][j]))
      const before=closed && j===0 ? n-1 : Math.max(0,j-1), after=closed && j===n ? 1 : Math.min(n,j+1)
      return V(row[after]).sub(V(row[before])).cross(along).normalize()
    }))
    for(let i=1;i<=last;i++) for(let j=1;j<=n;j++) {
      const c=typeof col==='function' ? col(i,j) : col
      const k=[[i-1,j-1],[i-1,j],[i,j],[i,j-1]].map(([s,t])=>vertex(V(rows[s][t]),normals[s][t],c))
      index.push(k[0],k[1],k[2],k[2],k[3],k[0])
    }
  }
  // Oval section around a centre, spanned by two half-axes.
  function oval(centre,A,B,n=24) {
    return Array.from({length:n+1},(_,j)=>{
      const b=(j%n)*tau/n
      return centre.map((v,k)=>v+A[k]*Math.cos(b)+B[k]*Math.sin(b))
    })
  }
  // Follow [x,y,radius] points in an upright plane at a constant z.
  function spine(col,points,z,steps=48,n=32) {
    const curve=new T.CatmullRomCurve3(points.map(V))
    loft(col,Array.from({length:steps+1},(_,i)=>{
      const c=curve.getPoint(i/steps), d=curve.getTangent(i/steps), l=Math.hypot(d.x,d.y), r=Math.max(.005,c.z)
      return oval([c.x,c.y,z],[-d.y/l*r,d.x/l*r,0],[0,0,r],n)
    }))
  }
  // Fins and ears swell at the root, then close in a rounded tip.
  function taper(col,root,tip,A,B,power=1.7,n=24) {
    loft(col,Array.from({length:17},(_,i)=>{
      const t=i/16, k=Math.max(.012,(1-t**power)**.8)
      return oval(root.map((v,j)=>v+(tip[j]-v)*t),A.map(v=>v*k),B.map(v=>v*k),n)
    }))
  }
  function strut(col,start,end,r,R=r,n=12) {
    const d=V(end).sub(V(start)).normalize()
    const A=new T.Vector3(0,0,1).cross(d).normalize(), B=d.clone().cross(A)
    loft(col,[[start,r],[end,R]].map(([v,s])=>
      oval(v,A.clone().multiplyScalar(s).toArray(),B.clone().multiplyScalar(s).toArray(),n)))
  }

  // Repeated ornament. Runs are straight, rings face outward from an axis.
  const run = (A,B,gap,draw) => {
    const d=V(B).sub(V(A)), n=Math.max(1,Math.round(d.length()/gap)), yaw=Math.atan2(-d.z,d.x)
    for(let i=0;i<n;i++) draw(...V(A).addScaledVector(d,(i+.5)/n).toArray(),yaw)
  }
  const ring = (x,y,z,r,n,draw,from=0,to=tau) => {
    for(let i=0;i<n;i++) {
      const t=from+(to-from)*(i+.5)/n
      draw(x+r*Math.sin(t),y,z+r*Math.cos(t),t)
    }
  }
  const dentil = (col,s=.2) => (x,y,z,yaw) => box(col,x,y,z,s*.62,s,s*.8,0,yaw)
  const profile = [[.052,0],[.052,.05],[.03,.075],[.058,.17],[.062,.23],[.04,.34],[.024,.43],[.044,.47],[.044,.52]]
  const baluster = (col,s=1) => (x,y,z) => turn(col,x,y,z,profile.map(([r,h])=>[r*s,h*s]),10)
  // Fluted shaft with entasis, moulded base and scrolled capital.
  // Yaw turns the capital, so a round building's columns face away from its axis.
  function column(x,y,z,h,r,yaw=0) {
    const marble=0xfff7e4, sand=0xedd4ac, gold=0xf0b858, teal=0x167788
    const c=Math.cos(yaw), s=Math.sin(yaw), at=(u,v,w)=>[x+c*u+s*w,v,z-s*u+c*w]
    box(sand,x,y+.13*r,z,2.9*r,.26*r,2.9*r,0,yaw)
    turn(marble,x,y,z,[[1.42,.26],[1.47,.34],[1.42,.43],[1.24,.47],[1.18,.54],[1.24,.61],[1.3,.67],[1.24,.74],[1.06,.78]]
      .map(v=>v.map(n=>n*r)),32)
    const bottom=.76*r, top=h-1.24*r
    const flute=k=>1-.075*Math.pow(Math.abs(Math.sin(k*Math.PI/4)),.8)
    // Dark foot and rain-sheltered collar on fluted limestone.
    loft((i,j)=>i===1?0x968668:i===2?0xc8b89c:i===5?0xbaa685:j%4===2?0xd4c6ae:marble,[0,.035,.19,.7,.94,1].map((t,i)=>Array.from({length:81},(_,k)=>{
      const b=(k%80)*tau/80, R=r*(1-.13*t*t)*(i===0||i===5 ? 1 : flute(k%80)*(1+.024*Math.sin(9*b+x+z+17*t)))
      return [x+R*Math.sin(b),y+bottom+(top-bottom)*t,z+R*Math.cos(b)]
    })))
    turn(gold,x,y,z,[[.86*r,top-.02*r],[.98*r,top],[1.02*r,top+.07*r],[.98*r,top+.14*r],[.86*r,top+.16*r]],32)
    turn(teal,x,y,z,[[.88*r,top+.14*r],[.93*r,top+.36*r],[1.16*r,top+.6*r]],32)
    const scroll=once('scroll',()=>new T.TorusGeometry(.3,.075,8,28))
    for(const side of [-1,1]) {
      const Y=y+h-.62*r
      rod(sand,.36*r,at(side*r,Y,-1.02*r),at(side*r,Y,1.02*r))
      for(const t of [-1,1]) {
        piece(marble,scroll,...at(side*r,Y,t*1.03*r),0,r,yaw)
        ball(gold,...at(side*r,Y,t*1.05*r),.13*r,.13*r,.07*r,0,yaw)
      }
    }
    box(sand,x,y+h-.38*r,z,2.3*r,.26*r,2.1*r,0,yaw)
    box(marble,x,y+h-.13*r,z,2.8*r,.26*r,2.5*r,0,yaw)
  }
  function finishMesh(x=0,y=0,z=0) {
    const g=new T.BufferGeometry()
    for(const [key,data,n] of [['position',position,3],['normal',normal,3],['color',colour,3],['finish',finish,4]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,n))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.userData.structure='sculpt'
    g.userData.islands=islands
    const mesh=new T.Mesh(g,material(T,cityLight,twilight,light))
    if(solid) mesh.material.shadowSide=T.BackSide
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=name
    mesh.position.set(...p(x,y,z))
    mesh.rotation.order='YXZ'
    mesh.rotation.y=a
    scene.add(mesh)
    return mesh
  }
  return {piece,box,cyl,ball,rod,rim,cone,turn,tri,quad,loft,spine,taper,strut,column,run,ring,dentil,baluster,finish:finishMesh}
}
