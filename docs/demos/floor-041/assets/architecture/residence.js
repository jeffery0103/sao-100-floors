import * as T from '../../three.module.min.js'

// World-space mineral flecks, fired clay and rough lime on the relief mesh.
export function reliefMaterial(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.76})
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 surfacePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n surfacePoint=position;')
    sh.fragmentShader=`
      varying vec3 surfacePoint;
      float gritHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float grain(vec2 p){
        vec2 i=floor(p), f=smoothstep(0.,1.,fract(p));
        return mix(mix(gritHash(i),gritHash(i+vec2(1,0)),f.x),
                   mix(gritHash(i+vec2(0,1)),gritHash(i+1.),f.x),f.y)-.5;
      }
    `+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 p=surfacePoint.xz+surfacePoint.y*vec2(.63,-.91);
      float speck=grain(p*98.)*(1.-smoothstep(.003,.025,length(fwidth(p))));
      float wear=grain(p*5.)+.6*grain(p*23.);
      float rain=grain(p*vec2(16.,1.7));
      diffuseColor.rgb*=1.+.32*speck+.24*wear+.10*rain;
      float roughnessFactor=clamp(.74+.23*wear+.18*speck,.4,.98);
    `)
  }
  return mat
}

// One mesh per nearby building. Work in metres, independent of atlas UVs.
export function residenceRelief({roofShape,windows},budget){
  const xyz=[],rgb=[],islands=[]
  function quad(a,b,c,d,color,shade=1){
    if(xyz.length/9+2>budget) return
    const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
    const w=length(a,b),h=length(a,d)
    if(w*h>.012) islands.push({first:xyz.length/3,w,h})
    for(const v of [a,b,c,a,c,d]){
      xyz.push(...v)
      rgb.push(color.r*shade,color.g*shade,color.b*shade)
    }
  }
  if(roofShape){
    const {r,l,ridge,h,peak,p,roof}=roofShape
    const clay=new T.Color(roof).lerp(new T.Color(0xa57959),.15)
    // Cut the last pan of each course at the hip. The next row overlaps
    // the previous row with a dark, exposed front lip.
    // Fit complete courses on larger houses before adding the window trim.
    const area=2*((r+ridge)*Math.hypot(l,peak-.1)+l*Math.hypot(r-ridge,peak-.1))
    const spacing=Math.max(1,Math.sqrt(area*145/Math.max(1,budget*.55)))
    for(const side of [1,-1]) for(const end of [false,true]){
      if(end && r-ridge<.01) continue // Connected houses have plain gables.
      const width=end?l:r, run=end?r-ridge:l, top=end?0:ridge
      const rows=Math.ceil(Math.hypot(run,peak-.1)/(.39*spacing))
      const cols=Math.ceil(width*2/(.275*spacing)), step=2*width/cols
      const pt=(u,v,dy)=>end?p(side*(r-run*v),h+.1+(peak-.1)*v+dy,-side*u)
                              :p(side*u,h+.1+(peak-.1)*v+dy,side*l*(1-v))
      for(let j=0;j<rows;j++){
        const v=j/rows, next=(j+1)/rows
        const bound=width-(width-top)*v, narrow=width-(width-top)*next
        for(let i=0;i<cols;i++){
          const x=i*step-width
          if(x>=bound || x+step<=-bound) continue
          const seed=Math.sin(i*73.34+j*14.3+side*7)
          const tone=.74+.12*seed+.06*Math.cos(i*11+j*7)
          let a,b,d
          for(let k=0;k<=3;k++){
            const u=x+step*k/3
            const lift=[0,.061,.049,0][k]*(1+.19*seed)
            const lo=Math.max(-bound,Math.min(bound,u))
            const hi=Math.max(-narrow,Math.min(narrow,u))
            const edge=v-(.028+.021*seed)/rows
            const A=pt(lo,edge,.055+lift+.012*seed), B=pt(hi,next,.015+lift)
            const D=pt(lo,edge,.005+lift)
            if(k){
              quad(a,A,B,b,clay,tone)
              quad(d,D,A,a,clay,tone*.53)
            }
            a=A;b=B;d=D
          }
        }
      }
    }
  }
  // Quoins interlock at alternating lengths. They only consume the
  // near-house triangle budget and never extend onto a shared party wall.
  if(roofShape && roofShape.ridge<roofShape.r-.01){
    const {r,l,h,p}=roofShape
    const stone=new T.Color(0xd5b897)
    const rows=Math.ceil(h/.345), course=h/rows
    for(let j=0;j<rows && xyz.length/9+48<budget;j++){
      for(const sx of [-1,1]) for(const sz of [-1,1]){
        const key=j*13.33+sx*5+sz*9, projection=.048+.017*Math.sin(key)
        const corner=(x,y,z)=>p(sx*(r-.32+projection-x),y,sz*(l-.33+projection-z))
        const v=j*course+.012,t=(j+1)*course-.007
        const a=corner(0,v,0),b=corner(0,t,0)
        for(const end of [0,1]){
          const len=((j+end)%2?.26:.49)+.038*Math.sin(key+end)
          const u=end?0:len,w=end?len:0
          const c=corner(u,v,w),d=corner(u,t,w)
          quad(a,b,d,c,stone,.87+.12*Math.cos(key))
          quad(c,d,corner(u+.065,t,w+.065),corner(u+.065,v,w+.065),stone,.61)
          quad(a,c,corner(u+.065,v,w+.065),corner(.065,v,.065),stone,.54)
        }
      }
    }
  }
  const stone=new T.Color(0xf2dabb), wood=new T.Color(0xb79a70)
  for(const {pt,u,v,height,width,tint,door,arched} of windows){
    if(xyz.length/9+144>budget) break
    const half=width*.43, spring=v+height*.91-(arched?half:0)
    function band(x,y,X,Y,w,depth,color){
      const len=Math.hypot(X-x,Y-y), dx=(Y-y)*w/len, dy=(x-X)*w/len
      const a=pt(u+x,y,depth), b=pt(u+X,Y,depth)
      const c=pt(u+X+dx,Y+dy,depth), d=pt(u+x+dx,y+dy,depth)
      quad(a,b,c,d,color)
      quad(a,b,pt(u+X,Y,.024),pt(u+x,y,.024),color,.63)
      quad(c,d,pt(u+x+dx,y+dy,.024),pt(u+X+dx,Y+dy,.024),color,.78)
    }
    for(const s of [-1,1]){
      band(s*half,v,s*half,spring,s*.098,.124,stone)
      if(door) continue
      const off=u+s*.818, slat=new T.Color(tint)
      for(let i=0;i<14;i++){
        const y=v+.12+i*(height-.22)/14+.005*Math.sin(19*i+off)
        quad(pt(off-.17,y,.104),pt(off+.17,y,.104),pt(off+.17,y+.084,.055),pt(off-.17,y+.084,.055),slat,1.24)
      }
      for(const edge of [-1,1]) band(s*.818+edge*.17,v+.08,s*.818+edge*.17,v+height-.05,edge*.032,.105,slat)
    }
    if(!door) band(-.016,v+.06,-.016,spring,.032,.064,wood)
    if(arched){
      const arc=t=>[half*Math.sin(t),spring+half*Math.cos(t)]
      for(let i=-5;i<5;i++) band(...arc(i*Math.PI/10),...arc((i+1)*Math.PI/10),-.096,.13,stone)
    }else band(-half-.1,spring,half+.1,spring,-.115,.145,stone)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.userData.structure="relief"
  g.userData.islands=islands
  g.computeVertexNormals()
  return g
}
