// MIT · F045 streets, shores and biomes. Dimensions in metres.
import * as T from '../floor-041/three.module.min.js';
import {profiles,isRidge,ground,wet,hits,roads,lakes,trunks,branches,gorgeEdges,places,block,canWalk,R} from './map.mjs';
const {PI,sin,cos,hypot,abs}=Math;
const city=(x,z)=>z< -550&&z> -1610&&x> -1190&&x<1050;
const town=(x,z)=>city(x,z)||hypot(x,z)<205;
export function paving([x,z,u,v,w]){
 return city((x+u)/2,(z+v)/2)?w>=10?0xd6bf99:0xc2ab8c:w>=10?0xb69d80:w>=7?0xb5a683:0x9b8969;
}
// One shared mesh of folded sprays, including broad, irregular lower branches.
export function crown(pine){
 const xyz=[],uv=[];
 for(let k=0;k<36;k++){
  const a=k*2.4,y=k/38,r=(pine?.52*(1-y):.48*Math.sqrt(1-(y*2-1)**2))*(.82+.17*sin(k*71));
  const p=(t,w,h)=>[r*(t*cos(a)-w*sin(a)),y+h,r*(t*sin(a)+w*cos(a))];
  const base=p(0,0,0),tip=p(1,0,pine?-.13:.09),mid=p(.48,0,.18);
  for(const side of [-1,1]){
   const b=p(.59,side*.92,.006);
   xyz.push(...base,...mid,...b,...mid,...b,...tip);
   const edge=side<0?0:1;
   uv.push(.5,0,.5,.5,edge,.5,.5,.5,edge,.5,.5,1);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();return g;
}

export function furnish({box,add,post,hedge}){
 let seed=7859;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const iron=0x394d50,brass=0xb88a55,stone=0xa99377,wood=0x6b4934;
 const safe=(x,z,r)=>hypot(x,z)<R-4&&!hits(x,z,roads,r)&&canWalk(x,z)&&
  !places.some(([,a,b])=>hypot(x-a,z-b)<6+r);
 // One continuous stone cheek per flight. Keep the walking lane at
 // most eight metres wide even on a broad boulevard, and leave pads open.
 for(const a of profiles.values()){
  const rows=a.sections;
  for(let i=0;i<rows.length;i++){
   const first=rows[i];
   if(first.kind!=='step')continue;
   while(rows[i+1]?.kind==='step')i++;
   const last=rows[i],run=last.r-first.l,dy=last.y+last.rise-first.y;
   for(const side of [-1,1]){
    const [x,z]=a.point((first.l+last.r)/2,side*(Math.min(8,a.width)/2-.11));
    const angle=Math.atan2(a.dx,a.dz),pitch=-Math.atan2(dy,run);
    box(stone,x,first.y+dy/2+.06,z,.22,.55,hypot(run,dy),angle,pitch);
    box(brass,x,first.y+dy/2+.36,z,.24,.065,hypot(run,dy),angle,pitch);
   }
  }
 }
 // Regular bay lengths along each bridge, shortened at junctions.
 for(const e of roads){
  if(isRidge(e))continue;
  const [x,z,u,v,w]=e,L=hypot(u-x,v-z),dx=(u-x)/L,dz=(v-z)/L;
  const n=Math.ceil(L/4),l=L/n,angle=Math.atan2(dx,dz);
  for(let i=0;i<n;i++){
   const a=x+dx*l*(i+.5),b=z+dz*l*(i+.5),built=city(a,b);
   if(abs(b-1260)<4&&abs(a+810)<24||abs(b-1550)<5&&a> -866&&a< -640||abs(a+960)<160&&abs(b+890)<65||abs(a-550)<61&&abs(b+1340)<136||
      abs(a+820)<70&&b>920&&b<1300||hypot(a-179,b+234)<52)continue;
   const span=wet(a,b);
   if(!span&&i%(built?8:22)!==3)continue;
   for(const s of [-1,1]){
    const X=a+s*dz*(w*.5+.18),Z=b-s*dx*(w*.5+.18);
    if(roads.some(f=>f!==e&&hits(X,Z,[f],l*.6)))continue;
    const y=profiles.get(e).level(l*(i+.5));
    if(span){
     // Paired stone piers and a transverse bearer every third bay.
     if(i%3===1){
      const px=X-s*dz*.87,pz=Z+s*dx*.87;
      post(0x686352,px,y-1.32,pz,.97,2.44,.97);
      box(stone,px,y-.8,pz,1.25,.29,1.25,angle);
      if(s===1)box(wood,a,y-.35,b,w+.14,.33,.55,angle);
     }

     const rail=(c,h,t,d)=>box(c,X,y+h,Z,t,d,l+.02,angle);
     rail(stone,-.26,.52,.69);rail(wood,.53,.115,.13);rail(brass,.98,.18,.12);
     const px=X-dx*l/2,pz=Z-dz*l/2;
     box(iron,px,y+.38,pz,.32,1.46,.32,angle);
     box(brass,px,y+1.13,pz,.43,.13,.43,angle);
    }else if(s===(Math.floor(i/(built?8:22))%2?1:-1)&&safe(X,Z,.08)&&!wet(X,Z,.4)){
     const high=built?3.55:1.18;
     box(stone,X,y-.24,Z,.55,1.28,.55,angle);
     post(iron,X,y+high*.5,Z,.2,high,.2);
     for(const h of [high-.16,high+.36])box(brass,X,y+h,Z,.53,.12,.53,angle);
     box(built?0xffdf9a:0x447e77,X,y+high+.1,Z,.37,.49,.37,angle);
     block(X,Z,.46,.46);
    }
   }
  }
 }
 // Independent seed keeps house positions unchanged when planting shorelines.
 function shore(x,z,t){
  if(hypot(x,z)>R-3||wet(x,z,.08)||!safe(x,z,1)||abs(x+820)<25&&z>900&&z<1290)return;
  const y=ground(x,z);
  if(town(x,z)){
   if(z> -850||abs(x-550)<70||x< -790)return;
   box(stone,x,y-.11,z,.89,.96,1.68,t);
   box(0xdac8a5,x,y+.4,z,.96,.15,1.72,t);
  }else{
   const r=.35+random()**2*2.4;
   add(hedge,random()<.5?0x716e60:0x827d6e,x,y-.08,z,r*1.6,r*.89,r,t,random()*.5);
   if(z< -1600||random()<.38)return;
   for(let j=0;j<5;j++){
    const X=x+random()-.5,Z=z+random()-.5,h=.51+random()*.95;
    box(j===1?0xb19c58:0x69773e,X,ground(X,Z)+h*.41,Z,.046,h,.08,t+j,random()*.6);
   }
  }
 }
 for(const e of [...trunks,...branches]){
  if(gorgeEdges.has(e))continue;
  const [x,z,u,v,w]=e,L=hypot(u-x,v-z),t=Math.atan2(u-x,v-z);
  for(const s of [-1,1])for(let j=1;j<L;j+=city(x,z)?1.73:4+random()*13){
   const r=s*(w/2+(city(x,z)?.54:.4+random()*1.8));
   shore(x+j*sin(t)+r*cos(t),z+j*cos(t)-r*sin(t),t);
  }
 }
 for(const [x,z,w,d] of lakes)for(let j=0;j<2*PI;j+=(2+random()*5)/Math.max(w,d)){
  shore(x+(w+1)*cos(j),z+(d+1)*sin(j),Math.atan2(-w*sin(j),d*cos(j)));
 }
 // Fractured ridges on high ground and the windswept outer rim.
 for(let i=0;i<2700;i++){
  const x=random()*5500-2750,z=random()*5500-2750,y=ground(x,z);
  if(hypot(x,z)>R-35||city(x,z)||y<145&&hypot(x,z)<2360||!safe(x,z,20)||wet(x,z,17))continue;
  const size=4+random()*11;
  for(let j=-1;j<=1;j++){
   const X=x+j*size*.46,Z=z+j*2;
   add(hedge,j?0x716f64:0x8c887c,X,ground(X,Z)-.5,Z,size*.89,size*(j?.87:1.58),size,.51,.28);
   block(X,Z,size*.64,size*.7);
  }
 }
}
