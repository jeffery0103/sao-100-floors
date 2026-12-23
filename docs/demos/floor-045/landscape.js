// MIT · AI-assisted floor blockout. Repeated volumes share geometry and draw calls.
import * as T from '../floor-041/three.module.min.js';
import {carvings} from './carvings.js';
import {survey} from './survey.js';
import {furnish,crown as foliage} from './districts.js';
import {leaves} from './understory.js';
import {weather} from './craft.js';
import {gaugeY,channels,bents,freeboard,R,cell,roofY,ground,seedRoads as roads,streams,lakes,trunks,branches,waterColors,gorgeRows,gorgeEdges,hits,wet,block,canWalk,places,lots} from './map.mjs';
export function build(scene){
 const {sin,cos,PI,abs,hypot}=Math, tau=2*PI;
 let seed=45;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const choose=a=>a[Math.floor(rand()*a.length)];
 const sand=0xe4cca2,iron=0x38505a,blue=waterColors.main,teal=0x177d81,gold=0xebac44;
 const matte=weather(new T.MeshStandardMaterial({roughness:.91,side:T.DoubleSide}));
 const boxGeo=new T.BoxGeometry(),cyl=new T.CylinderGeometry(.5,.5,1,10),fir=foliage(true),oak=foliage(false),hedge=new T.IcosahedronGeometry(.5,0);
 let detail=false;
 const local=[];
 const batches=new Map(),stamp=new T.Object3D();
 function add(geo,c,x,y,z,w,h,d,ry=0,rx=0){
  stamp.position.set(x,y,z);stamp.rotation.set(rx,ry,0,'YXZ');stamp.scale.set(w,h,d);stamp.updateMatrix();
  const key=geo.id+':'+Number(detail);
  if(!batches.has(key))batches.set(key,{geo,detail,rows:[]});
  batches.get(key).rows.push([stamp.matrix.clone(),new T.Color(c)]);
 }
 const box=(...a)=>add(boxGeo,...a),post=(...a)=>add(cyl,...a);
 const meadow=new Set([0x99905d,0x687851,0x80895b,0x929363,0x798277,0x647952,0x95895e,0x637954,0x596c51,0x889a91,0xc4c7b7]);
 const tiles=new Map(),tint=new T.Color();
 // Retain whole triangles at tile boundaries, including diagonal road seams.
 const sector=(x,z,n)=> Math.min(n-1,Math.floor((R+x)*n/(2*R)))*n+Math.min(n-1,Math.floor((R+z)*n/(2*R)));
 // Split the hillside and surface canal around the entrance, preserving
 // exact interpolated edges on every intersected triangle.
 function tri(a,b,c,color){
  if(Math.max(a[0],b[0],c[0])<=160||Math.min(a[0],b[0],c[0])>=181||
     Math.max(a[2],b[2],c[2])<=-238||Math.min(a[2],b[2],c[2])>=-230){
   emit(a,b,c,color);return;
  }
  let poly=[a,b,c];
  for(const [axis,edge,sign] of [[0,160,1],[0,181,-1],[2,-238,1],[2,-230,-1]]){
   if(!poly.length)return;
   const inside=[],outside=[];
   let p=poly.at(-1),u=sign*(p[axis]-edge);
   for(const q of poly){
    const v=sign*(q[axis]-edge);
    if((u<0)!==(v<0)){
     const cut=p.map((n,i)=>n+(q[i]-n)*u/(u-v));
     inside.push(cut);outside.push(cut);
    }
    (v<0?outside:inside).push(q);
    p=q;u=v;
   }
   for(let j=2;j<outside.length;j++)emit(outside[0],outside[j-1],outside[j],color);
   poly=inside;
  }
 }
 function emit(a,b,c,color){
  const id=sector(a[0],a[2],6);
  if(!tiles.has(id))tiles.set(id,{vertices:[],colors:[],water:[]});
  const {vertices,colors,water}=tiles.get(id);
  vertices.push(...a,...b,...c);tint.set(color);
  const retaining=color===0x95836b||color===0x887962||color===0x866e57;
  const type=color===0x5fc7dc?-6:retaining?-5:meadow.has(color)?-3:color===blue?1:color===waterColors.branch?2:color===0xb59770?-2:color===0xbba285||color===0xa88f73?-4:
   [0xd6bf99,0xc2ab8c,0xb69d80,0xb5a683,0x9b8969,0xb39771].includes(color)?-1:0;
  water.push(type,type,type);
  for(let i=0;i<3;i++)colors.push(tint.r,tint.g,tint.b);
 }
 function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color)}
 function tile(x,z){
  const r=Math.max(1,hypot(x,z)/R);return [x/r,ground(x/r,z/r),z/r];
 }
 const cover=survey(tri,quad);
 // Pull the outermost grid cells onto the exact circular boundary.
 for(let x=-R;x<R;x+=cell)for(let z=-R;z<R;z+=cell){
  if(hypot(x+10,z+10)>R+15)continue;
  const a=tile(x,z),b=tile(x,z+cell),c=tile(x+cell,z+cell),d=tile(x+cell,z);
  const shade=sin(x/280+cos(z/140))+cos(z/200)+rand()*.34;
  if(x>=-120&&x<120&&z>=-1840&&z< -1600)continue;
  const base=a[1]>490?0xc4c7b7:a[1]>340?0x889a91:a[1]>236?0x596c51:
   x<180&&x> -240&&z> -470&&z<90?0x768077:
   abs(x-550)<450&&abs(z+1250)<370?0xbfae8e:
   x>=-680&&x<=-240&&z>=-820&&z< -600?(z< -760?0x879e65:z< -700?0x78a775:0xa4bb74):
   x>=-800&&x<=100&&z>=-1360&&z<=-960?(x< -380?0xb5b079:0xd4be97):
   x>=100&&x<930&&z>=-880&&z<=-560?(z< -760?0xc3ac85:0xdbbf91):
   abs(x+1000)<160&&z> -1300&&z< -920?0x968b72:
   abs(x+900)<530&&abs(z-845)<360?0x637954:
   z< -1700?0x798277:x< -1370?0x647952:x>1320?0x95895e:
   z>1820?0x99905d:shade<-.35?0x687851:shade<1?0x80895b:0x929363;
  cover(x,z,a,b,c,d,base);
 }
 // A water section spans both banks at a single elevation. Faceted rock
 // shoulders use the exact same triangle diagonal as the walking surface.
 for(let i=1;i<gorgeRows.length;i++){
  const a=gorgeRows[i-1],b=gorgeRows[i];
  for(let j=0;j<a.length-1;j++){
   if(j===5)continue;
   const band=Math.min(j,10-j);
   const grass=a[j][1]>340?0x889a91:a[j][1]>236?0x596c51:0x82a965;
   const rock=[grass,grass,0x77796b,0x605d58,0x4d534d,0x214257];
   quad(a[j],b[j],b[j+1],a[j+1],rock[band]);
  }
  const drop=a[5][1]-b[5][1], plunge=drop>25;
  const point=(row,k,h)=>[row[5][0]+(row[6][0]-row[5][0])*k,row[5][1]+h,row[5][2]];
  // A still reach then a vertical curtain; bank geometry follows the rock.
  const t0=channels.get([...gorgeEdges][i-1]).cuts;
  const at=(t,k,y)=>{
   const p=point(a,k,0),q=point(b,k,0);
   return [p[0]+t*(q[0]-p[0]),y,p[2]+t*(q[2]-p[2])];
  };
  const length=hypot(a[5][2]-b[5][2],(a[5][0]+a[6][0]-b[5][0]-b[6][0])/2);
  for(const [j,p] of t0.entries()){
   const next=t0[j+1],l=p.s/length,r=next?next.s/length:1;
   quad(at(l,0,p.y),at(r,0,p.y),at(r,1,p.y),at(l,1,p.y),blue);
   if(next)quad(at(r,0,p.y),at(r,0,next.y),at(r,1,next.y),at(r,1,p.y),0x5ebed9);
   const bank=t=>a[5][1]-drop*t;
   for(const k of [0,1])quad(at(l,k,bank(l)),at(r,k,bank(r)),at(r,k,p.y),at(l,k,p.y),0x4d534d);
  }
  const lerp=(t,k)=>at(t,k,t0.findLast(p=>p.s<=t*length).y+.03);
  for(let k=0;k<(drop>9?24:5);k++){
   const seed=i*55+k*13;
   const u=.5+.46*sin(seed*7.5);
   const t=.27+.26*cos(seed*.27),w=.014+.009*sin(seed);
   const v=Math.min(t+.025,(t0.find(p=>p.s>t*length)?.s??length)/length-.0001);
   const c=plunge?0xd1fbf9:drop>9?0x65c6da:0x4199bd;
   quad(lerp(t,u),lerp(v,u-w),lerp(v,u+w),lerp(t,u+.004),c);
  }
  if(plunge){
   for(let j=1;j<12;j++){
    const [x,y,z]=point(b,j/12,.18-freeboard);
    add(hedge,0xe1f8ee,x,y,z+1+sin(j),5,1.1+.6*cos(j*3),4);
   }
  }
  if(i===gorgeRows.length-1)continue;
  for(const k of [2,3,8,9]){
   const [x,y,z]=b[k];
   const r=4.5+2.8*sin(i+k);
   add(hedge,k%2?0x666663:0x777667,x,y,z,r*2,r*2.6,r*2.4);
   for(let n=1;n<=5;n++){
    const u=x+sin(k*12+i*7+n*2)*14,v=z+cos(i+k*2+n)*9;
    if(wet(u,v,3))continue;
    const h=ground(u,v),size=3+1.6*cos(k*i+n*13);
    if(n<3)add(hedge,0x63665d,u,h,v,2*size,2.2*size,2.4*size);
    else if(k===2||k===9){
     post(0x594731,u,h+size*.58,v,.45,size*1.43,.45);
     add(fir,0x325f49,u,h+size*.48,v,2.9*size,3.7*size,2.9*size);
    }
   }
  }
 }
 // Trestle walk. Each sleeper follows the centreline, never the cross slope.
 const timber=0x70482f;
 function beam(a,b,size,color){
  const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
  box(color,x+dx/2,y+dy/2,z+dz/2,size,size,hypot(dx,dy,dz)+.025,Math.atan2(dx,dz),-Math.atan2(dy,hypot(dx,dz)));
 }
 function offset([x,z,y,n,m],s,h){return [x+n*s,y+h,z+m*s]}
 for(let i=1;i<bents.length;i++){
  const a=bents[i-1],b=bents[i],L=hypot(b[0]-a[0],b[1]-a[1]);
  const n=Math.ceil(L/.37);
  for(let j=0;j<n;j++){
   const at=(t,s)=>offset(a.map((v,k)=>v+(b[k]-v)*t),s,0);
   const A=at(j/n,-2.1),B=at(j/n,2.1),C=at((j+1)/n,2.1),D=at((j+1)/n,-2.1);
   quad(A,B,C,D,[0xb78151,0xb98859,0xa87850,0xc19160][(i+j)%4]);
  }
  const low=p=>[p[0],p[1]-.23,p[2]];
  const sides=s=>[offset(a,s,0),offset(b,s,0)];
  for(const s of [-1,1]){
   const [u,v]=sides(s*2.1);
   quad(u,v,low(v),low(u),timber);
   beam(offset(a,s*1.85,-.3),offset(b,s*1.85,-.3),.29,timber);
   for(const h of [.53,1.08])beam(offset(a,s*1.99,h),offset(b,s*1.99,h),.115,h===.53?timber:0xaf7741);
   const [x,y,z]=offset(a,s*1.99,0);
   box(timber,x,y+.47,z,.17,1.31,.17);
   box(gold,x,y+1.14,z,.209,.09,.209);
   if(L<3&&i%2)continue;
   const [X,Y,Z]=offset(a,1.57*s,0),bed=ground(X,Z),H=Y-bed;
   if(H>.36){
    post(0x665e52,X,bed-.05,Z,.75,.84,.75);
    box(timber,X,bed+H/2-.2,Z,.39,H+.18,.39);
    if(H>2.6)beam([X,bed+.12,Z],offset(a,-1.57*s,-.42),.18,0x5f4537);
    if(H>5)for(let h=1;h<H-.45;h+=4){
     const level=Math.min(h+4,H-.25);
     const end=offset(b,s*1.57,-h);
     beam([X,Y-h,Z],end,.21,timber);
     beam([X,Y-level,Z],end,.18,iron);
     if(s>0)beam([X,Y-h,Z],offset(a,-1.57,-h),.19,timber);
    }
   }
  }
  quad(low(offset(a,-2.1,0)),low(offset(b,-2.1,0)),low(offset(b,2.1,0)),low(offset(a,2.1,0)),timber);
  beam(offset(a,-2.13,-.38),offset(a,2.13,-.38),.26,0x523a2d);
 }
 // Old adit. The feed lip and tail stand on the same profile as the stream.
 const chalk=0xe4d6b7,bronze=0xba8446;
 const lip=ground(140,-225);
 // Interlocked spill sheets. Use the same seam on both sides of each
 // strip, accelerating into the plunge pool and clearing the dry gallery.
 for(let j=0;j<18;j++){
  const side=(n,k)=>{
   const z=-229.9+k*.96;
   return [140+49*n+sin(k*1.71)*n,lip+.35-(lip-39)*n**1.48,z];
  };
  for(let k=0;k<16;k++){
   const a=k/16,b=(k+1)/16;
   quad(side(a,j),side(a,j+1),side(b,j+1),side(b,j),0x5fc7dc);
  }
  add(hedge,0xd5f8ed,190+sin(j),41.25,-229+j*.93,6,1.36,2);
 }
 // Break up the lip with a scalloped spill and a turbulent apron. The
 // still reaches on either side remain horizontal, even along a bend.
 for(const [edge,a] of channels){
  if(gorgeEdges.has(edge)||a.z>2600)continue;
  const w=a.width;
  for(let i=1;i<a.cuts.length;i++){
   const {s,y}=a.cuts[i],h=a.cuts[i-1].y-y;
   if(h<.4||h>28)continue;
   const run=Math.min(h*1.16+1.2,((a.cuts[i+1]?.s??a.L)-s)*.65);
   const at=(j,t)=>{
    const k=j/16,bulge=sin(k*PI)**.42*(.82+.12*sin(j*2.4+s)+.06*cos(j+s));
    const [x,z]=a.point(s+run*t*bulge,(k-.5)*w);
    return [x,y+h*(1-t*t),z];
   };
   for(let j=0;j<16;j++){
    for(let k=0;k<4;k++)quad(at(j,k/4),at(j+1,k/4),at(j+1,(k+1)/4),at(j,(k+1)/4),0x5fc7dc);
    const p=at(j,1);
    if(w>=18&&(j===1||j===15)&&!hits(p[0],p[2],roads,6)){
     const r=at(j,.68);
     add(hedge,0x5b6057,r[0],y+h*.32,r[2],w*.25,h*1.59,run*1.86,Math.atan2(a.dx,a.dz));
    }
    if(j&&!hits(p[0],p[2],roads,1))add(hedge,0xaccfc2,p[0],y+.03,p[2],w*.14,.28+.15*cos(j),w*.14);
   }
  }
  // Inset gravel toes along open banks. No random draws from the town seed.
  if(w<18||a.z< -550)continue;
  for(const sign of [-1,1])for(let s=5;s<a.L-5;s+=3.7){
   const [x,z]=a.point(s,sign*(w/2-.53)),y=a.level(s);
   if(hits(x,z,roads,4)||wet(...a.point(s,sign*(w/2+2))))continue;
   const r=3.6+1.52*sin(s*.127)+1.1*cos(s*.52+sign);
   const [u,v]=a.point(s,sign*(w/2-r*.58));
   if(r>4)add(hedge,0x64695c,u,y-.57,v,r*.86,1.8+.38*cos(s),r*.9,s);
   add(hedge,s%5<2?0x64695c:0x797863,x,y-.27,z,r,1.5+.44*r,5.8,Math.atan2(a.dx,a.dz));
  }
 }
 // Continuous folded rock faces on both sides of the bypass. Return the
 // top and outer edges into the hillside so there are no loose rock stacks.
 for(const sign of [-1,1]){
  const at=(u,t)=>{
   const z=(sign<0?-238.4:-212)+sign*u;
   const ridge=sin(u*.28+t*3)+.32*sin(u*1.24-t*5)+.16*cos(u*3.6+t*7)+.22*sin(t*72+u*.48);
   const taper=Math.min(1,u/12);
   const ledge=Math.floor(t*11+sin(u*.166)*.34);
   const height=lip+ridge*1.8-u*.24;
   const y=24+(height-24)*t;
   const flank=Math.min(1,(110-u)/28);
   const x=197-41*t+flank*taper*(ridge*2.64+sin(ledge*5+u*.04)*.72+4.3)-38*(1-flank);
   return [x,y,z];
  };
  for(let i=0;i<220;i++){
   const u=i*.5;
   for(let j=0;j<58;j++){
    const t=j/58,s=(j+1)/58;
    const a=at(u,t),b=at(u+.5,t),c=at(u+.5,s),d=at(u,s);
    const seam=d[0]-a[0],tone=sin(u*.9+Math.floor(t*9))+.6*cos(u*3+t*4);
    const col=seam>1?0x626961:seam< -2?0x727968:t>.94?0x627452:tone>.55?0x737269:tone<-.5?0x545f5e:0x626865;
    if(sign<0)quad(a,b,c,d,col);else quad(a,d,c,b,col);
    if(!i){
     const back=p=>[135,p[1],p[2]];
     quad(a,d,back(d),back(a),0x475351);
    }
   }
   const a=at(u,1),b=at(u+.5,1);
   quad(a,b,[131,ground(131,b[2])-3,b[2]],[131,ground(131,a[2])-3,a[2]],0x617444);
  }
 }
 // The masonry at the dry edge is built with the walkable portal.
 // Quay foundations extend to the new low water line.
 // Marked masonry bridge, old reeds and twin water-level staffs.
 for(const s of [-1,1]){
  const z=1260+3.58*s;
  for(let i=-5;i<=5;i++){
   const x=-810+4*i;
   if(Math.abs(x+821)<2.6||s<0&&Math.abs(x+833)<2)continue;
   box(iron,x,gaugeY-.72,z,1.2,3.46,1.2);
   box(chalk,x,gaugeY+1.03,z,1.55,.28,1.55);
   if(i<5&&Math.abs(x+2+821)>3&&(s>0||Math.abs(x+2+833)>3))box(bronze,x+2,gaugeY+.75,z,4,.19,.22);
  }
  for(const [x,b,h] of [[-817,1265,10],[398,-1214,215]]){
   const u=x+s*2.4;
   post(iron,u,h+2,b,.48,5,.48);
   for(let k=0;k<10;k++)box(k%2?chalk:gold,u,h+.5+k*.38,b-.25,k%2?.48:.87,.15,.12);
  }
 }
 post(0xc45332,398,214.84,-1214,3,2.5,3);
 post(chalk,398,216.27,-1214,1,.55,1);
 for(let i=0;i<260;i++){
  const x=-810+choose([-1,1])*(19+rand()*8),z=1120+rand()*201;
  if(hits(x,z,roads,1)||Math.abs(x+833)<3)continue;
  const y=ground(x,z);
  for(let n=0;n<3;n++)box(n===1?0xad934c:0x868e4a,x+n*.22,y+.66,z,.11,1+rand(),.1,0,.23*n);
 }
 // Stone posts and brass coping on both sides of the west lookout.
 for(const s of [-1,1])for(let i=0;i<6;i++){
  const x=-230+s*(5+2*i),z=-1146,y=ground(x,z);
  post(chalk,x,y+.74,z,.47,1.75,.47);
  post(gold,x,y+1.67,z,.54,.18,.54);
  if(i<5){
   const rise=ground(x+2*s,z)-y;
   box(bronze,x+s,y+1.45+rise/2,z,.15,.13,hypot(2,rise),s*PI/2,-Math.atan(rise/2));
  }
 }
 const underside=-88;
 // Cylinder wall, segmented guard rail, steel trusses and the underside.
 const rimSides=720;
 for(let i=0;i<rimSides;i++){
  const edge=(a,h)=>[R*sin(a),h??ground(R*sin(a),R*cos(a)),R*cos(a)];
  const a=i*tau/rimSides,b=(i+1)*tau/rimSides;
  quad(edge(a),edge(b),edge(b,underside),edge(a,underside),i%12===0?0xbe985c:iron);
  const x=(R-1)*sin(a),z=(R-1)*cos(a);
  post(iron,x,ground(x,z)+.8,z,1,1.6,1);
  for(const h of [.6,1.44])quad(edge(a,edge(a)[1]+h),edge(b,edge(b)[1]+h),edge(b,edge(b)[1]+h+.13),edge(a,edge(a)[1]+h+.13),iron);
  if(i%30===15){
   const X=x*.98,Z=z*.98;
   const span=roofY-underside,mid=(roofY+underside)/2;
   post(iron,X,mid,Z,38,span,38);block(X,Z,38,38);
   for(let j=0;j<6;j++){
    const angle=a+j*PI/3;
    box(teal,X+18*sin(angle),mid,Z+18*cos(angle),3.8,span,3,angle);
   }
   for(let j=1;j<8;j++)post(gold,X,roofY*j/8,Z,44,5,44);
   post(iron,X,roofY-13,Z,50,26,50);
   post(gold,X,roofY-4,Z,58,8,58);
  }
 }
 const ceiling=new T.Mesh(new T.CircleGeometry(R,192),new T.MeshBasicMaterial({color:0xc5e3df,side:T.DoubleSide}));
 ceiling.rotation.x=PI/2;ceiling.position.y=roofY;scene.add(ceiling);
 // Ceiling ribs meet the centre collar and each of the 24 column capitals.
 // Keep them under the same parent so the top-down map remains unobstructed.
 const rim=(inner,outer,offset,color)=>{
  const m=new T.Mesh(new T.RingGeometry(inner,outer,192),new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  m.position.z=offset;ceiling.add(m);
 };
 const rimR=(R-1)*.98;
 rim(148,206,2,0x436770);
 rim(202,207,2.2,0xc29a56);
 rim(158,163,2.2,0xd8af65);
 rim(rimR-22,rimR+22,2,0x638689);
 rim(rimR-25,rimR-21,2.2,0xd8af65);
 const ribs=new T.InstancedMesh(boxGeo,new T.MeshBasicMaterial({color:0x81a7a6}),24);
 for(let j=0;j<24;j++){
  const a=(j+.5)*tau/24,r=(rimR+150)/2;
  stamp.position.set(r*sin(a),r*cos(a),.85);
  stamp.rotation.set(0,0,-a);
  stamp.scale.set(9,rimR-150,1.5);
  stamp.updateMatrix();ribs.setMatrixAt(j,stamp.matrix);
 }
 ribs.computeBoundingSphere();ceiling.add(ribs);
 // Continuous central core, socketed into the floor and the ceiling.
 const shaft=new T.CylinderGeometry(.5,.5,1,72);
 function drum(d,bottom,top,color){
  add(shaft,color,0,(bottom+top)/2,0,d,top-bottom,d);
 }
 const base=ground(0,150),sill=base+22,crown=roofY-30;
 drum(300,underside,sill,iron);
 drum(262,sill-2,crown+2,0xc4b28d);
 drum(298,crown,roofY,iron);
 drum(300,roofY-8,roofY,gold);
 drum(290,crown-6,crown+3,teal);
 const bays=8,pitch=(crown-sill)/bays;
 for(let k=0;k<=bays;k++){
  const y=sill+k*pitch;
  drum(284,y-5,y+5,teal);
  drum(290,y-4,y-2,gold);
  drum(292,y+3,y+5,iron);
  if(k===bays)break;
  for(let i=0;i<24;i++){
   const a=i*tau/24,b=a+PI/24;
   box(iron,133*sin(a),y+pitch/2,133*cos(a),8,pitch,12,a);
   box(0x836f55,139*sin(a),y+pitch/2,139*cos(a),3.2,pitch-8,1.5,a);
   box(iron,131*sin(b),y+pitch*.54,131*cos(b),13,pitch*.64,2,b);
   box(0x32888d,132*sin(b),y+pitch*.54,132*cos(b),9,pitch*.60,1.5,b);
   box(gold,133*sin(b),y+pitch*.54,133*cos(b),1,pitch*.61,1,b);
   if(k===bays-1||k===0){
    const top=k===bays-1;
    box(iron,139*sin(a),top?crown-13:sill+13,139*cos(a),13,32,11,a);
   }
  }
 }
 box(0x163643,0,47,150,25,24,3);
 for(let i=-1;i<=1;i++)box(gold,i*12,47,152,2,24,1);
 // Buildings are dimensioned individually, never stretched from the original street.
 const canBuild=(x,z,r)=>!(x>-1085&&x< -799&&z> -1000&&z< -842)&&!wet(x,z,r)&&!hits(x,z,roads,r)&&!places.some(([,a,b])=>hypot(x-a,z-b)<r+10);
 function house(x,z,w,d,f){
  const y=ground(x,z),h=f*3.25;
  const bed=Math.min(...[-1,1].flatMap(a=>[-1,1].map(b=>ground(x+a*w/2,z+b*d/2))));
  box(0x998977,x,(y+bed)/2-.5,z,w,y-bed+1.2,d);
  box(choose([0xebe7c6,0xebc596,0xe3d7c1]),x,y+h/2-1,z,w,h+2,d);
  const tile=choose([teal,0x98553b,0x4c6d76]),pitch=.49;
  box(iron,x,y+h+.12,z,w+.96,.29,d+1);
  for(const s of [-1,1]){
   box(tile,x+s*(w/4+.24),y+h+.32+(w/4+.24)*Math.tan(pitch),z,d+1.35,.31,(w/2+.56)/cos(pitch),PI/2,s*pitch);
   tri([x-w/2,y+h,z+s*d/2],[x+w/2,y+h,z+s*d/2],[x,y+h+.31+w*.266,z+s*d/2],0xc9af85);
   box(0x73513e,x+s*(w/2-.16),y+h*.5,z,.4,h,d+.32);
  }
  box(0x96765e,x+w*.23,y+h+1.38,z-d*.25,1,4.6,1.1);
  box(iron,x+w*.23,y+h+3.74,z-d*.25,1.24,.24,1.34);
  for(let k=0;k<4;k++){
   const t=k*PI/2,U=k%2?d:w,V=k%2?w:d;
   const trim=(c,a,b,l,m,n)=>box(c,x+a*cos(t)+V/2*sin(t),y+b,z-a*sin(t)+V/2*cos(t),l,m,n,t);
   for(let i=0;i<f;i++){
    trim(0x987659,0,i*3.25,U,.23,.45);
    for(let j=-1;j<=1;j++){
     const door=!i&&!j,mid=3.25*i+(door?1.27:1.74);
     trim(door?0x5d4030:0x345860,j*U*.284,mid,1.75,door?2.56:1.61,.22);
     trim(0xc9aa7d,j*U*.284,mid+.85,2.03,.14,.4);
     trim(0xb8996b,j*U*.284,mid,.088,1.65,.31);
    }
   }
   if(k%2===0)trim(tile,0,2.86,U*.59,.2,2.1);
  }
  block(x,z,w,d);
 }
  // Stone plinths meet the actual slope; each facade faces the nearest street.
 for(const {id,x,z,y,base,w,d,wall,roof,side,floors,key} of lots){
  const h=floors*3.6,angle=side*PI/2,u=side%2?d:w,v=side%2?w:d;
  const front=(c,a,b,t,width,height,depth)=>box(c,x+a*cos(angle)+t*sin(angle),y+b,z-a*sin(angle)+t*cos(angle),width,height,depth,angle);
  box(0x978476,x,(base+y)/2,z,w,y-base+1.1,d);
  const plaster=key%5<2?wall:[0xead7b5,0xd4b794,0xe5c69f][key%3];
  const slate=key%4===1?0x765045:key%4===2?0x505e61:roof;
  box(plaster,x,y+h/2+.4,z,w,h,d);
  block(x,z,w,d);
  for(const s of [-1,1]){
   const pitch=.39;
   box(slate,x+s*(w/4+.15),y+h+w*.1+.83,z,d+1.1,.46,(w/2+.85)/cos(pitch),PI/2,s*pitch);
   tri([x-w/2,y+h+.65,z+s*d/2],[x+w/2,y+h+.65,z+s*d/2],[x,y+h+w*.205+.88,z+s*d/2],plaster);
   detail=true;
   for(let j=0;j<floors;j++){
    front(iron,s*(u/2+.02),j*3.6+2,0,.18,1.62,v*.62);
    for(let t=-1;t<=1;t++)front(0x6d9d9b,s*(u/2+.13),j*3.6+2,t*v*.19,.12,1.39,v*.145);
   }
   front(iron,s*(u/2-.33),h/2,v/2,.46,h,.4);
   for(let j=0;j<floors;j++){
    front(0x947458,s*u/2,j*3.6+.66,0,.42,.24,v+.44);
    for(let t=-1;t<=1;t++){
     front(0xd2b78b,s*(u/2+.21),j*3.6+2,t*v*.19,.18,1.54,.105);
     front(0x97694e,s*(u/2+.23),j*3.6+1.14,t*v*.19,.51,.2,v*.166);
    }
   }
  }
  detail=false;
  box(slate,x,y+h+.57,z,w,.37,d);
  box(iron,x,y+h+.77,z,w+.35,.23,d+.35);
  detail=true;
  front(0x5a4435,0,1.67,v/2,id===1?2.2:1.42,2.28,.23);
  for(const s of [-1,1])front(0x41737c,s*u*.28,1.95,v/2,u*.29,1.75,.24);
  for(let j=1;j<floors;j++){
   front(iron,0,2+j*3.6,v/2,u*.81,1.74,.2);
   for(let k=-2;k<=2;k++)front(0x8fbfba,k*u*.157,2+j*3.6,v/2+.13,u*.126,1.4,.11);
  }
  front([0xe5ac45,iron,0xae5367,0x6da453,teal,0xcb6942,0x447b87,0x356866,0x7d4d3e][id],0,3.5,v/2+1,u-.9,.25,2.5);
  for(let j=1;j<floors;j++){
   front(0x78543e,0,.91+j*3.6,v/2+.22,u+.15,.21,.54);
   for(let k=-2;k<=2;k++){
    front(0xbfa683,k*u*.157,2+j*3.6,v/2+.21,.065,1.39,.075);
    front(0xbfa683,k*u*.157,2.28+j*3.6,v/2+.21,u*.126,.07,.075);
   }
  }
  for(const s of [-1,1]){
   const along=s*(u/2-.85),out=v/2+1.97;
   const foot=ground(x+along*cos(angle)+out*sin(angle),z-along*sin(angle)+out*cos(angle))-y;
   front(0x583f34,along,(3.45+foot)/2,out,.21,3.65-foot,.21);
   front(0x87725b,along,foot+.13,out,.41,.5,.41);
   front(bronze,s*(u/2-.85),3.13,v/2+1.97,.36,.24,.35);
   front(0x614736,s*.89,1.65,v/2+.19,.18,2.47,.4);
  }
  if(floors>1&&key%3===1){
   front(iron,0,4.88,v/2+1.89,u-.98,.105,.12);
   for(let k=-8;k<=8;k++)front(iron,k*.47,4.23,v/2+1.89,.066,1.31,.066);
  }
  // Stairs span the plinth on sloping lots, and a stoop separates shop and cart traffic.
  const drop=y-ground(x+sin(angle)*v/2,z+cos(angle)*v/2)+.55;
  const count=Math.max(2,Math.ceil(drop/.18));
  for(let k=0;k<count;k++){
   const tread=2.19/count,top=.54-drop*k/count;
   front(0xbd9874,0,top-.38,v/2+(k+.5)*tread,3.1,.76,tread);
  }
  if(id===2){
   for(let i=-2;i<=2;i++)front([0xe7b476,0x925677,0x297789][(i+2+key)%3],i*2,5.32,v/2+.55,1.66,2.7,.11);
  }else if(id===4||id===1){
   box(0x885548,x+w*.29,y+h+1.5,z-d*.33,2,6,2);
   box(iron,x+w*.29,y+h+4.5,z-d*.33,2.5,.6,2.5);
  }else if(id===3||id===5){
   for(let k=0;k<3;k++)front([0xde906c,0xe0b74a,0xbc7097][k],(k-1)*3,1,v/2+.43,2.75,.54,.76);
  }
  detail=false;
 }
 // Quay copings break at crossings. The path surface remains continuous across water.
 for(const edge of streams){
  const [x,z,u,v,w]=edge;
  if(x>=-605&&x<=-255&&z>=-820&&z< -600)continue;
  if(z< -1420||z> -550||x< -1220||x>1040)continue;
  const len=hypot(u-x,v-z),n=Math.ceil(len/9),dx=(u-x)/len,dz=(v-z)/len;
  for(let i=0;i<n;i++)for(const sign of [-1,1]){
   const a=x+dx*len*(i+.5)/n+sign*dz*(w/2+.64),b=z+dz*len*(i+.5)/n-sign*dx*(w/2+.64);
   if(hits(a,b,roads,5)||wet(a,b,.2)||b> -920&&b< -856&&abs(a+1000)<88)continue;
   if(x===-560&&z===-1110&&b> -1044&&b< -1004)continue;
   const channel=channels.get(edge),y=channel.level(len*(i+.5)/n);
   const base=Math.min(y-.4,ground(a,b)-.25);
   box(0xb69e7e,a,(base+y+1.23)/2,b,1.55,y+1.23-base,len/n+.04,Math.atan2(dx,dz));
  }
 }
 for(let x=-1240;x<=-960;x+=28)for(let z=-1030;z<=-770;z+=30)
  if(canBuild(x,z,10)&&rand()>.22&&!lots.some(p=>hypot(p.x-x,p.z-z)<18))house(x,z,8,11,1+Math.floor(rand()*2));
 for(let x=-200;x<0;x+=50)for(let z=-714;z< -555;z+=14){
  if(canBuild(x,z,10)){const c=choose([0xe59b85,0xe5ba53,0xb889ac]);
   for(let a=-8;a<=8;a+=2)for(let b=-2;b<=2;b+=2){
    const Y=ground(x+a,z+b);
    add(hedge,0x496443,x+a,Y+.29,z+b,2.68,1.32,2.47);
    for(let n=0;n<3;n++)add(hedge,c,x+a+sin(n*2)*.51,Y+.81,z+b+cos(n*2)*.51,.61,.46,.65);
   }}
 }
 // Dedicated portal for the polishing guild. Blender XY profiles face south.
 function carved(name){
  const [pos,idx]=carvings[name],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos.map(v=>v*.0001),3));
  g.setIndex(idx);g.computeVertexNormals();return g;
 }
 const arch=carved('portico'),crest=carved('crest');
 {
  const x=850,z=-1175,y=ground(x,z);
  for(const s of [-1,1]){
   const a=x+s*14.6;
   for(const t of [-1,1]){
    add(arch,chalk,a,y+3.41,z+t*2.75,1.48,1.16,1.38);
    add(arch,bronze,a,y+3.4,z+t*3.19,1.34,1.07,.24);
   }
   for(const t of [-1,1]){
    const px=a+t*4.1;
    box(iron,px,y+1.61,z,.98,4.29,5.46);
    box(chalk,px,y+.38,z,1.4,1.45,6.52);
    block(px,z,1.36,6.51);
   }
   box(iron,a,y+7.36,z,10.21,.6,6.74);
   for(const t of [-1,1])box(teal,a,y+8.36,z+t*1.8,10.54,.45,4.21,0,t*.41);
   add(crest,bronze,a,y+9.22,z,1.37,1.37,1.37);
  }
  box(iron,x,y+7.86,z,20.47,.86,4.92);
  for(const t of [-1,1]){
   box(teal,x,y+9.64,z+t*1.67,20.8,.42,4.25,0,t*.58);
   box(bronze,x,y+8.5,z+t*2.48,20.1,.22,.34);
  }
  const dial=new T.TorusGeometry(2,.13,8,56);
  add(dial,bronze,x,y+8.21,z+3.73,1,1,1);
  post(iron,x,y+8.21,z+3.54,3.87,.29,3.87,0,PI/2);
  const leaf=carved('leaf');
  for(let i=0;i<12;i++){
   const t=i*PI/6;
   box(chalk,x+sin(t)*1.66,y+8.21+cos(t)*1.66,z+3.74,.11,.32,.13);
  }
  add(leaf,bronze,x,y+7.56,z+3.83,2.9,1.83,1);
  add(crest,bronze,x,y+10.48,z,1.92,1.92,1.92);
 }
 for(const [x,z,n] of [[-1110,1534,2],[1490,620,5]]){
  const y=ground(x,z);
  for(let j=-n;j<=n;j++){
   const a=x+j*8;
   if(!hits(a,z,roads,1.3)){
    const bed=ground(a,z),top=y+8;
    post(0xb19d82,a,(top+bed)/2-.52,z,1.6,top-bed+1.28,1.6);
    for(const h of [bed+.16,bed+1,top-1,top-.32]){
     post(iron,a,h,z,2.08,.45,2.08);
     post(bronze,a,h+.26,z,2.16,.11,2.16);
    }
    block(a,z,2,2);
   }
  }
  box(0x806045,x,y+8.52,z,n*16+5,1.28,3.36);
  for(const s of [-1,1]){
   box(teal,x,y+9.76,z+s*1.32,n*16+6,.36,3.32,0,s*.42);
   box(bronze,x,y+8.04,z+s*1.74,n*16+5,.21,.24);
  }
  box(iron,x,y+10.49,z,n*16+6,.31,.41);
  for(let j=-n*4;j<=n*4;j++)box(iron,x+j*2,y+8.5,z,.22,1.34,4.4);
  for(const s of [-1,1]){
   const a=x+s*5.6;
   post(iron,a,y+7.15,z,.095,1.8,.095);
   post(0xffcf7a,a,y+6.28,z,.81,1.23,.81);
   for(const h of [5.6,6.93])post(bronze,a,y+h,z,1,.21,1);
  }
 }

 // Contour fences and orchards between the last houses and the forest.
 for(let row=0;row<7;row++){
  const z=-925+row*24;
  for(let k=0;k<36;k++){
   const x=-1390+k*4,b=z+4*sin(k/8+row),y=ground(x,b);
   if(!canBuild(x,b,4))continue;
   if(row%3===0){
    const rise=ground(x+4,b)-y;
    box(0x957454,x,y+.62,b,.23,1.5,.23);
    for(const h of [.51,1.12])box(0xbf9967,x+2,y+h+rise/2,b,.14,.15,hypot(4,rise),PI/2,-Math.atan(rise/4));
   }else if(k%6===0){
    post(0x754534,x,y+1.7,b,.42,3.7,.42);
    add(oak,0x66864b,x,y+2,b,6,4.5,6,x);
   }else{
    for(let j=0;j<4;j++)add(hedge,[0xffca63,0xe98281,0xe7edb5][row%3],x+j,ground(x+j,b)+.31,b,1,.69,1.32);
   }
  }
 }
 // Low quay warehouses and broken arcades along the old works.
 for(let i=0;i<10;i++){
  const x=-1070+i*18,z=1508+9*sin(i);
  if(!canBuild(x,z,10)||lots.some(p=>hypot(p.x-x,p.z-z)<19))continue;
  house(x,z,12,13,1+i%2);

 }
 for(let i=0;i<11;i++){
  const x=1430+16*i,z=687;
  if(!canBuild(x,z,4))continue;
  const y=ground(x,z),h=i===3||i===8?3:12;
  post(0x8f9484,x,y+h/2-.5,z,4,h+1,4);
  box(chalk,x,y+h,z,5,1.5,5);
  block(x,z,3,3);
  if(h===12&&i<10&&i!==2&&i!==7){
   const slope=ground(x+16,z)-y;
   box(0x828578,x+8,y+13.4+slope/2,z,4,2,hypot(16,slope),PI/2,-Math.atan(slope/16));
  }
 }
 // Two stationary overshot wheels on the abandoned east race.
 const hoop=new T.TorusGeometry(1,.045,7,48);
 hoop.name='east-mill-rim';
 for(const x of [1482,1502]){
  const z=614,Y=ground(x,z)+4.39;
  if(hits(x,z,roads,4.2))continue;
  for(const s of [-1,1]){
   const a=x+s*4.93,h=ground(a,z);
   box(0x958975,a,(h+Y+4.6)/2-.5,z,1.29,Y+5.6-h,3.8);
   for(let i=0;i<6;i++)box(i===5?bronze:0x72685e,a,Y+4.51-i*1.31,z,1.45,.19,3.93);
   box(0x574536,x+s*2.17,Y-2,z+1.47,.38,.42,5.9,PI/2,-s*.735);
   add(hoop,bronze,x,Y,z+s*.64,3.62,3.62,3.62);
   add(hoop,iron,x,Y,z+s*.65,3.21,3.21,3.21);
   post(0x624633,x,Y-2,z+s*1.44,.65,5.52,.65);
  }
  post(iron,x,Y,z,1.33,4.55,1.33,0,PI/2);
  for(let j=0;j<24;j++){
   const t=j*PI/12;
   if(j%2===0)box(0x755137,x+sin(t)*1.72,Y+cos(t)*1.72,z,.27,.38,3.48,PI/2,t-PI/2);
   box(0x926342,x+sin(t)*3.61,Y+cos(t)*3.61,z,1.57,.23,.85,PI/2,t);
  }
  box(iron,x,Y+4.86,z,11.55,.54,3.36);
  for(const s of [-1,1])box(bronze,x,Y+5.27,z+s*1.55,11.65,.38,.26);
  block(x,z,11.22,4.1);
 }
 // Shade trees occupy the setback, outside the pedestrian clear width.
 for(const [x,z,u,v,w] of roads){
  if(z> -920||z< -1575||x< -790||x>980)continue;
  const L=hypot(u-x,v-z),dx=(u-x)/L,dz=(v-z)/L;
  for(let j=13;j<L;j+=23)for(const s of [-1,1]){
   const a=x+j*dx+s*(w/2+3)*dz,b=z+j*dz-s*(w/2+3)*dx;
   if(abs(a-550)<85||abs(a+230)<67||!canBuild(a,b,2.6)||!canWalk(a,b)||
      lots.some(p=>abs(a-p.x)<p.w/2+3&&abs(b-p.z)<p.d/2+3))continue;
   const Y=ground(a,b);
   post(0x967556,a,Y-.35,b,2.4,1.85,2.4);
   post(chalk,a,Y+.57,b,2.58,.25,2.58);
   post(0x684432,a,Y+2.4,b,.42,4.9,.42);
   add(oak,0x678145,a,Y+2.52,b,6,5.39,6,a);
   block(a,b,2.48,2.48);
  }
 }
 furnish({box,post,add,hedge});

 // Mountain groves follow the contour outside the trestle and cliff cut.
 for(let j=0;j<210;j++){
  const x=153+(j*91.373)%570,z=-1790+(j*67.49)%187;
  if(!canBuild(x,z,8)||sin(x*.061)+cos(z*.112)<-.1)continue;
  const y=ground(x,z),h=7+4*sin(j*2.51);
  post(0x584834,x,y+h*.21,z,.48,h*.73,.48);
  add(fir,j%2?0x315342:0x496453,x,y+h*.23,z,h*.75,h,h*.75,x);
  block(x,z,.51,.51);
 }
 // Trunks block movement while branches overhang the clearing.
 for(let i=0;i<24300;i++){
  const x=rand()*5400-2700,z=rand()*5400-2700;
  if(hypot(x,z)>2720||hypot(x,z)<220||abs(x-550)<486&&abs(z+1250)<408||
    x>=-910&&x<=1030&&z>=-1390&&z<=-550||abs(x+1100)<207&&abs(z+895)<174||(abs(x+827)<19&&z>920&&z<1270)||abs(x+350)<420&&abs(z+650)<170)continue;
  const forest=hypot(x+1650,z+1100)<510;
  if(x>114&&x<210&&abs(z+234)<80||hypot(x-1494,z-628)<24||abs(x+995)<140&&abs(z-1550)<63)continue;
  if(!forest&&sin(x/149)*cos(z/161)+rand()*.8<.53||!canBuild(x,z,5))continue;
  const h=forest?10+rand()*9:5+rand()*8,y=ground(x,z);
  box(0x765437,x,y+h*.24,z,.48,h*.58,.48);
  const pine=forest||z< -1710;
  add(pine?fir:oak,choose(pine?[0x25493d,0x33584a]:[0x61723e,0x496841,0x748046,0x365740]),x,y+h*.26,z,h*.79,h*.78,h*.79,x);
  block(x,z,.48,.48);
 }
 const ripple={value:0};
 ceiling.userData.flow=ripple;
 const terrainMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,roughness:.88});
 // Preserve the atlas colours. Close to the surface add joint lines in
 // sandstone paving, fine mineral grain and broken ripples on blue reaches.
 terrainMat.onBeforeCompile=s=>{
  s.vertexShader='attribute float channel; varying float river; varying vec3 surfaceP;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n surfaceP=position;river=channel;');
  s.uniforms.flow=ripple;
  s.fragmentShader=`uniform float flow; varying vec3 surfaceP; varying float river;
  float seed45(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
   q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
  }
  float field45(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(seed45(i),seed45(i+vec2(1,0)),f.x),mix(seed45(i+vec2(0,1)),seed45(i+1.),f.x),f.y);
  }
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 st=surfaceP.xz;
   float nearField=1.-smoothstep(64.,315.,distance(surfaceP,cameraPosition));
   float relief=0.;
   vec2 slope45=vec2(0.);
   if(river< -5.5){
    float h=surfaceP.y+flow*6.;
    float foam=field45(st*1.75+vec2(.15*h,.11*h));
    float strands=field45(st*4.+vec2(.06*h,-.12*h));
    diffuseColor.rgb=mix(vec3(.029,.189,.21),vec3(.42,.68,.62),smoothstep(.12,.96,foam*.62+strands*.38));
   }else if(river< -4.5){
    // Running bond on the vertical faces only, with derivative-filtered joints.
    vec3 wallNormal=abs(cross(dFdx(surfaceP),dFdy(surfaceP)));
    vec2 stone=vec2(wallNormal.x>wallNormal.z?st.y:st.x,surfaceP.y)*vec2(.76,1.85);
    vec2 pix=max(vec2(.001),fwidth(stone));
    stone.x+=mod(floor(stone.y),2.)*.5;
    vec2 joint=abs(fract(stone+.5)-.5);
    vec2 line=1.-smoothstep(vec2(.009),vec2(.018)+pix,joint);
    float fade=1.-smoothstep(.08,.38,max(pix.x,pix.y));
    diffuseColor.rgb=vec3(.48,.395,.29)*(1.+fade*(.16*(seed45(floor(stone))-.5)-.34*max(line.x,line.y)));
   }else if(river< -3.5){
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.34,.24),smoothstep(12.,45.,distance(surfaceP,cameraPosition)));
   }else if(river< -2.5){
    float variation=.5+.23*sin(st.x*.014+sin(st.y*.029))+.17*cos(st.y*.022+st.x*.019)+.1*field45(st*.05);
    float slope=smoothstep(160.,390.,surfaceP.y);
    vec3 grass=mix(vec3(.11,.166,.065),vec3(.28,.284,.124),variation);
    vec3 alpine=mix(vec3(.092,.13,.092),vec3(.34,.362,.315),smoothstep(260.,470.,surfaceP.y));
    diffuseColor.rgb=mix(grass,alpine,slope);
   }
   if(river>.5&&cameraPosition.y<650.){
    float shoal=field45(st*.042)*.64+field45(st*.21)*.36;
    diffuseColor.rgb=mix(vec3(.018,.122,.169),vec3(.049,.287,.283),shoal);
   }
   if(nearField>0.){
    float fleck=fract(52.982*fract(dot(floor((st+surfaceP.y*.37)*39.),vec2(.06711,.00583))));
    vec3 col=diffuseColor.rgb;
    if(river< -5.5){col+=.04*fleck;}else if(st.x>139.&&st.x<190.&&st.y> -230.&&st.y< -212.&&col.b>col.r*1.09&&col.g>col.r*1.1&&surfaceP.y>41.){
     float t=surfaceP.y*.32+flow*4.1;
     float thread=st.y*17.+sin(surfaceP.y*.15+st.y*7.)+.44*sin(t+st.y*3.);
     float froth=smoothstep(.32,1.,sin(thread)*.72+sin(thread*1.68)*.28);
     float spray=1.-smoothstep(39.,49.,surfaceP.y);
     col=mix(vec3(.09,.38,.44),vec3(.74,.89,.87),clamp(froth*.42+.09*fleck+.23+.095*sin(t+thread*.4)+spray,0.,1.));
    }else if(river>.5){
     float chop=field45(st*vec2(.73,2.2)+vec2(flow*.29,-flow*.55));
     slope45=vec2(chop-.5,field45(st*1.5-flow*.38)-.5)*.32*nearField;
     float wave=sin(st.y*8.3+sin(st.x*3.3+flow)+st.x*.74)*sin(st.x*1.45+st.y*4.3+sin(st.y*6.+flow));
     col=col*(.8+.46*chop)+vec3(.14,.22,.24)*smoothstep(.53,1.,wave)*(1.-smoothstep(12.,65.,distance(surfaceP,cameraPosition)));
    }else{
     float grit=field45(st*9.8);
     float stain=field45(st*.35)*.55+field45(st*1.7)*.45;
     relief=(grit*.46+fleck*.15+stain*.39)*nearField;
     col*=.52+.21*grit+.14*fleck+.49*stain;
     if(col.g>col.r*1.05&&col.g>col.b*1.18){
      float band=field45(st*.033+stain*.25);
      col*=mix(vec3(.52,.67,.59),vec3(1.41,1.18,.98),band);
     }
     if(river< -1.5&&river> -2.5){
      vec2 deck=st*vec2(1.24,2.28);
      deck.x+=mod(floor(deck.y),2.)*.5;
      float edge=max(abs(fract(deck.x)-.5),abs(fract(deck.y)-.5));
      float joint=smoothstep(.46,.497,edge)*(1.-smoothstep(10.,48.,distance(surfaceP,cameraPosition)));
      col*=vec3(.88,.96,1.03)*(.77+.29*seed45(floor(deck))-.45*joint);
      relief-=.48*joint;
     }else if(river<-.5&&river> -1.5&&(st.y< -540.&&st.y> -1630.&&abs(st.x)<1200.||length(st)<320.)){
      vec2 uv=st*vec2(1.14,2.31)+.018*grit;
      uv.x+=.5*mod(floor(uv.y),2.);
      vec2 edge=abs(fract(uv)-.5);
      float joint=smoothstep(.457,.496,max(edge.x,edge.y))*(1.-smoothstep(9.,38.,distance(surfaceP,cameraPosition)));
      col*=(1.-.48*joint)*(.86+.26*seed45(floor(uv)));
      relief-=joint*.67;
     }
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,col,nearField);
   }
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   if(river>.5)roughnessFactor=.21;
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(normal+vec3(slope45-.41*vec2(dFdx(relief),dFdy(relief)),0.));
  `);
 };
 // Each static batch retains its full bounds and original instances. Group
 // by horizontal cell and size once; compact only on a visibility change.
 const view=new T.Frustum(),vp=new T.Matrix4();
 function partition(m,detail,tree){
  const chunks=new Map(),sphere=new T.Sphere(),matrix=new T.Matrix4();
  const g=m.geometry,inst=m.isInstancedMesh;
  const pos=g.attributes.position,v=new T.Vector3();
  const count=inst?m.count:pos.count/3;
  const matrices=inst&&m.instanceMatrix.array.slice(),colors=inst&&m.instanceColor.array.slice();
  if(!inst)g.setIndex(new T.BufferAttribute(Uint32Array.from({length:pos.count},(_,i)=>i),1).setUsage(T.DynamicDrawUsage));
  for(let i=0;i<count;i++){
   let range=Infinity;
   if(inst){
    m.getMatrixAt(i,matrix);
    sphere.copy(g.boundingSphere).applyMatrix4(matrix);
    const r=sphere.radius;
    range=detail?135:r<.7?110:r<1.8?210:tree?510:r<4?450:r<9?1120:Infinity;
   }else{
    sphere.center.fromBufferAttribute(pos,3*i);
    sphere.radius=0;
    for(let k=1;k<3;k++)sphere.expandByPoint(v.fromBufferAttribute(pos,3*i+k));
   }
   const {x,z}=sphere.center,size=inst?36:52;
   const key=Math.floor(x/size)+','+Math.floor(z/size)+','+range;
   let c=chunks.get(key);
   if(!c){
    c={bounds:new T.Sphere(),ids:[],range,active:true};
    chunks.set(key,c);
   }
   c.bounds.union(sphere);
   c.ids.push(i);
  }
  const groups=Array.from(chunks.values());
  local.push((p,camera,rangeScale)=>{
   let changed=false;
   for(const c of groups){
    const show=(!detail||!!p)&&(!camera||
      (c.bounds.distanceToPoint(p)<c.range*rangeScale&&(view.intersectsSphere(c.bounds)||m.castShadow&&c.bounds.distanceToPoint(p)<85)));
    if(c.active!==show){changed=true;c.active=show}
   }
   if(!changed)return;
   let n=0;
   for(const c of groups)if(c.active)for(const i of c.ids){
    if(inst){
     for(let j=0;j<16;j++)m.instanceMatrix.array[n*16+j]=matrices[i*16+j];
     for(let j=0;j<3;j++)m.instanceColor.array[n*3+j]=colors[i*3+j];
    }else for(let j=0;j<3;j++)g.index.array[n*3+j]=i*3+j;
    n++;
   }
   m.visible=n>0;
   if(inst){
    m.count=n;m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
   }else{
    g.setDrawRange(0,n*3);g.index.needsUpdate=true;
   }
  });
 }
 ceiling.userData.frontages=(p,camera,boost=false)=>{
  if(camera){
   camera.updateMatrixWorld();
   view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  for(const update of local)update(p,camera,boost?1.65:1);
 };
 for(const {vertices,colors,water} of tiles.values()){
 const shape=new T.BufferGeometry();
 shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 shape.setAttribute('channel',new T.Float32BufferAttribute(water,1));
 shape.computeVertexNormals();
 shape.computeBoundingSphere();
 const terrain=new T.Mesh(shape,terrainMat);terrain.receiveShadow=true;scene.add(terrain);partition(terrain,false,false);
 }
 const pineLeaves=leaves(true),oakLeaves=leaves(false);
 for(const {geo,detail,rows} of batches.values()){
  const m=new T.InstancedMesh(geo,geo===fir?pineLeaves:geo===oak?oakLeaves:matte,rows.length);
  rows.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)});
  m.computeBoundingSphere();m.castShadow=!detail&&geo===boxGeo;m.receiveShadow=true;m.matrixAutoUpdate=false;scene.add(m);
  partition(m,detail,geo===fir||geo===oak);
 }
 return ceiling;
}
