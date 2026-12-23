import * as T from 'three';
import {grove,randomField,density} from './grove.mjs';

// Stone grain and mossy soil in world metres. The pavement is one instanced batch.
export function mineral(mat){
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 surface;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      surface=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=`varying vec3 surface;
      float grain(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float cloud(vec2 p){
        vec2 cell=floor(p),a=fract(p);a=a*a*(3.-2.*a);
        return mix(mix(grain(cell),grain(cell+vec2(1,0)),a.x),
                   mix(grain(cell+vec2(0,1)),grain(cell+1.),a.x),a.y);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=surface.xz;
      float coarse=cloud(p*.91)*.7+cloud(p*4.)*.3;
      float grit=(cloud(p*44.)-.5)*clamp(1.-distance(cameraPosition,surface)*.07,0.,1.);
      if(surface.y<-.014){
        diffuseColor.rgb=mix(vec3(.083,.146,.034),vec3(.46,.57,.117),coarse);
        diffuseColor.rgb=mix(vec3(.32,.208,.116),diffuseColor.rgb,smoothstep(3.56,4.5,abs(p.x)+coarse*.55));
        diffuseColor.rgb*=1.+.5*grit;
      }else{
        diffuseColor.rgb*=.88+.24*coarse+.17*grit;
      }`);
  };
  mat.customProgramCacheKey=()=> 'kamdet-stone-v1';
}

function foliageMaterial(clock,leaf){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.uniforms.fieldTime=clock;
    s.vertexShader='uniform float fieldTime;attribute float flex;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float front=dot(position.xz,vec2(.72,.39))-fieldTime*1.92;
      float gust=.55*sin(front)+.28*cos(front*1.91+.7)+.17*sin(position.z*4.-fieldTime*3.);
      transformed.xz+=vec2(1.,.34)*flex*gust;`);
    if(leaf)s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb+=vec3(.008,.014,.005);`);
    if(!leaf)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(mat3(viewMatrix)*vec3(.12,1.,.06));`);
  };
  mat.customProgramCacheKey=()=>leaf?'kamdet-crown':'kamdet-blades';
  return mat;
}
function batch(){
  const points=[],colors=[],flex=[],indices=[];
  function vertex(x,y,z,c,f=0){
    points.push(x,y,z);colors.push(c.r,c.g,c.b);flex.push(f);return flex.length-1;
  }
  function geometry(){
    const geo=new T.BufferGeometry();
    for(const [key,data,n] of [['position',points,3],['color',colors,3],['flex',flex,1]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
    geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
    geo.boundingSphere.radius+=.25;return geo;
  }
  return {vertex,indices,geometry};
}

export function nature(scene,mobile=false,wind=true){
  const clock={value:0},rng=randomField(74031),tau=2*Math.PI;
  const pick=a=>a[Math.floor(rng()*a.length)];
  const grass=batch(),leaves=batch(),wood=batch();
  const C=hex=>new T.Color(hex);
  const stems=['#88ab44','#b2c94d','#739d43','#bccc61','#619146'].map(C);
  const bloom=['#5487ff','#718bff','#4972dc','#3075df','#e5f7ff'].map(C);
  const base=C('#364f26'),gold=C('#ffdf77');
  const {vertex:v,indices:idx}=grass;
  // Bent tapered ribbons. The dark roots never move.
  function blade(x,z,a,h,width,lean,col){
    const dx=Math.cos(a),dz=Math.sin(a),wx=-dz*width,wz=dx*width;
    const k=v(x-wx,-.022,z-wz,base);
    v(x+wx,-.022,z+wz,base);
    const X=x+dx*lean*.32,Z=z+dz*lean*.32;
    v(X-wx*.62,h*.61,Z-wz*.62,col,h*.11);
    v(X+wx*.62,h*.61,Z+wz*.62,col,h*.11);
    v(x+dx*lean,h,z+dz*lean,col,h*.31);
    idx.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  function flower(x,z,h,r,col){
    const f=h*.27, tilt=r*(rng()-.5),dx=r*(rng()-.5);
    const k=v(x-.009,-.02,z,base);v(x+.009,-.02,z,base);
    v(x+dx-.006,h,z,stems[0],f);v(x+dx+.006,h,z,stems[0],f);
    idx.push(k,k+1,k+2,k+1,k+2,k+3);
    x+=dx;
    const mid=v(x,h,z,gold,f);
    for(let j=0;j<5;j++){
      const a=tau*j/5+z;
      const p=(angle,d,y,c)=>v(x+Math.cos(angle)*d*r,h+y*r+Math.sin(angle)*tilt*d,z+Math.sin(angle)*d*r,c,f);
      const m=p(a-.63,.28,.07,gold);
      p(a+.63,.28,.07,gold);p(a-.54,.78,.27,col);p(a+.54,.78,.27,col);p(a,1,.38,col);
      idx.push(mid,m,m+1,m,m+1,m+2,m+1,m+2,m+3,m+2,m+3,m+4);
    }
  }
  for(let j=0;j<(mobile?4100:10900);j++){
    const x=(j%2?1:-1)*(3.88+rng()*15.08),z=.66+rng()*15.65;
    const weight=density(x,z);
    if(rng()>weight||Math.hypot(Math.abs(x)-4.7,z-6)<.45)continue;
    const h=.063+(.075+rng()*.24)*weight,col=pick(stems);
    for(let b=0;b<5;b++)blade(x+Math.sign(x)*rng()*.14,z+rng()*.14,b*2.4+z,h*(.56+rng()*.6),.014+rng()*.018,h*rng()*.72,col);
  }
  for(let j=0;j<(mobile?55:108);j++){
    const x=(j%2?1:-1)*(4.5+rng()*13.4),z=1.6+rng()*13.5;
    const col=pick(bloom);
    for(let b=0;b<13;b++){
      const X=x+rng()*1.5-.75,Z=z+rng()*1.5-.75;
      if(Math.abs(X)<3.97||Math.hypot(Math.abs(X)-4.7,Z-6)<.49)continue;
      const h=.22+rng()*.33;
      flower(X,Z,h,.038+rng()*.048,col);
      blade(X,Z,b,h*.59,.03,.18,stems[2]);
    }
  }

  const template=new T.IcosahedronGeometry(1),poly=template.attributes.position;
  function crown(x,y,z,r,col,sway){
    for(let i=0;i<poly.count;i++){
      const h=poly.getY(i);
      const color=col.clone().multiplyScalar(.87+h*.37);
      const k=leaves.vertex(x+poly.getX(i)*r,y+h*r*.79,z+poly.getZ(i)*r,color,sway*(1+.26*h));
      if(i%3===2)leaves.indices.push(k-2,k-1,k);
    }
  }
  const bark=['#523929','#6d4832','#815942','#906344'].map(C);
  function branch(x,y,z,X,Y,Z,r,R){
    const n=8;
    for(let j=0;j<=n;j++){
      const dx=Math.cos(j*tau/n),dz=Math.sin(j*tau/n),color=bark[j%4];
      const k=wood.vertex(x+dx*r,y,z+dz*r,color);
      wood.vertex(X+dx*R,Y,Z+dz*R,color);
      if(j)wood.indices.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  const hues=['#476f3d','#60883a','#799738','#599148','#9cad3c','#32684a'].map(C);
  function tree(x,z,r,h,near){
    const y=h*.36;
    branch(x,-.12,z,x+.13,y,z,r,r*.75);
    branch(x+.13,y,z,x-.21,h*.83,z+.24,r*.76,r*.21);
    for(let j=0;j<(near?8:5);j++){
      const a=j*2.4+x,d=h*(.14+rng()*.15);
      const X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d,Y=h*(.56+.35*j/(near?8:5));
      branch(x+.1,y*(1+j*.105),z,X,Y,Z,r*.53,r*.11);
      if(near)branch(x+Math.cos(a)*r*1.63,-.06,z+Math.sin(a)*r*1.63,x,.74,z,.11,r*.65);
      const hue=pick(hues);
      crown(X,Y,Z,h*.223,hue,.092);
      if(near)for(let b=0;b<(mobile?10:25);b++){
        const a=rng()*tau,l=h*(.14+rng()*.065),u=X+Math.cos(a)*l,w=Z+Math.sin(a)*l;
        const H=Y+(rng()-.39)*h*.29;
        const radius=h*(.046+rng()*.058);
        crown(u,H,w,radius,pick([hue,hue,pick(hues)]),.125);
        // Small leaf sprays break up the crown silhouette.
        for(let k=0;k<6;k++){
          const x=u+(rng()-.5)*1.53*radius,z=w+(rng()-.5)*1.53*radius,y=H+(rng()-.5)*radius;
          const c=pick(hues),m=leaves.vertex(x,y,z,c,.16);
          leaves.vertex(x+.16,y+.09,z+.08,c,.18);
          leaves.vertex(x+.07,y-.05,z+.15,c,.17);
          leaves.indices.push(m,m+1,m+2);
        }
      }
    }
    crown(x,h*.87,z,h*.25,pick(hues),.13);
  }
  for(const t of grove)tree(...t,true);
  for(let i=0;i<78;i++){
    const x=(i%2?1:-1)*(22+rng()*11),z=-58+rng()*82;
    tree(x,z,.36,5+rng()*7,false);
  }
  for(let i=0;i<37;i++)tree(-24+rng()*48,i%2?20+rng()*8:-56-rng()*7,.4,5+rng()*7,false);
  for(let i=0;i<200;i++){
    const x=(i%2?1:-1)*(6+rng()*12),z=1.1+rng()*1.26;
    crown(x,.19,z,.26+rng()*.62,pick(hues),.026);
  }
  template.dispose();
  const objects=[];
  for(const [source,mat,name] of [[wood,new T.MeshLambertMaterial({vertexColors:true}),'branches'],
    [leaves,foliageMaterial(clock,true),'canopy'],[grass,foliageMaterial(clock,false),'meadow']]){
    const mesh=new T.Mesh(source.geometry(),mat);
    mesh.name=name;mesh.castShadow=source!==grass;mesh.receiveShadow=true;
    scene.add(mesh);objects.push(mesh);
  }
  return {clock,update(dt){if(wind)clock.value+=dt},reset(){clock.value=0},
    dispose(){for(const mesh of objects){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()}}};
}
