// MIT · AI-assisted. North is negative Z. All dimensions in metres.
import * as T from '../floor-041/three.module.min.js';
import {canopy,weather} from './craft.js';
import {fixtures,initial,footprint,allowed,floorY} from './fixtures.mjs';
import {block,moveBlock,blocks,height} from './map.mjs';

export function buildMarket(scene){
 const base=new T.Group(),detail=new T.Group();
 base.position.set(550,floorY,-1250);base.add(detail);scene.add(base);
 const {PI,sin,cos}=Math, tau=PI*2;
 const cream=0xebdebb,limestone=0xd6bd94,ink=0x203d4a,bronze=0xac7736,gold=0xebb952;
 const pine=0x145966,sea=0x259598,brick=0xb5573f,glass=0x387e90;
 const cube=new T.BoxGeometry(),column=new T.CylinderGeometry(.5,.5,1,12);
 const ball=new T.IcosahedronGeometry(.5,0),arch=new T.TorusGeometry(1,.065,6,20,PI);
 const objects=new Map();
 let owner=null;
 const batches=new Map(),stamp=new T.Object3D();
 const paint=weather(new T.MeshStandardMaterial({roughness:.78,metalness:.08}));
 const crown=canopy(),foliage=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94});
 const shine=new T.MeshStandardMaterial({roughness:.24,metalness:.26,side:T.DoubleSide});
 function piece(g,c,x,y,z,w,h,d,angle=0,roll=0,pitch=0,parent=base,mat=paint){
  const id=[g.id,parent.id,mat.id].join('/');
  if(!batches.has(id))batches.set(id,{g,parent,mat,rows:[]});
  stamp.position.set(x,y,z);stamp.rotation.set(pitch,angle,roll,'YXZ');stamp.scale.set(w,h,d);stamp.updateMatrix();
  batches.get(id).rows.push([stamp.matrix.clone(),new T.Color(c),owner]);
 }
 const box=(...args)=>piece(cube,...args);
 const trim=(c,x,y,z,w,h,d,a=0,r=0,p=0)=>piece(cube,c,x,y,z,w,h,d,a,r,p,detail);
 const solid=(x,z,w,d)=>block(550+x,z-1250,w,d);
 function pier(x,z,h,r){
  piece(column,cream,x,h/2,z,r,h,r);
  box(limestone,x,.33,z,r*1.38,.66,r*1.38);
  for(const [y,k] of [[.72,1.36],[.94,1.1],[h-.5,1.14],[h-.24,1.46]])
   piece(column,y<1?ink:bronze,x,y,z,k*r,.22,k*r);
  solid(x,z,1.38*r,1.38*r);
 }
 // A continuous stone deck finishes flush with existing road tops.
 box(0xcab69b,0,-.312,-87,92,.64,212);
 for(let i=-4;i<=4;i++){
  for(let j=0;j<103;j++){
   const c=[0xe1cfad,0xe6d6b8,0xe9d9bc,0xe3d4b7][(j*7+i*i+j*i+900)%4];
   trim(c,i*2,.008,-190+j*2,1.977,.026,1.975);
  }
 }
 for(const side of [-1,1]){
  for(const [x,w,c] of [[8.7,.26,ink],[8.3,.12,bronze],[5.8,.35,pine],[5.4,.1,bronze]])
   box(c,x*side,.022,-88,w,.01,204);
  for(let z=-186;z<12;z+=4)trim(gold,side*5.8,.036,z,.46,.01,.46,PI/4);
 }
 // Compass rose at the transfer plaza.
 for(const [radius,width,c] of [[7,.16,pine],[6.6,.065,bronze],[3.4,.1,pine]]){
  const ring=new T.Mesh(new T.RingGeometry(radius-width,radius,72),new T.MeshStandardMaterial({color:c}));
  ring.rotation.x=-PI/2;ring.position.y=.045;ring.receiveShadow=true;detail.add(ring);
 }
 for(let i=0;i<16;i++){
  const a=i*PI/8;
  trim(i%2?bronze:pine,4.9*sin(a),.05,4.9*cos(a),.28,.013,i%2?1.7:2.8,a);
 }
 // Twin reflecting channels, built-in benches and a vaulted shopping arcade.
 for(const s of [-1,1]){
  for(const mid of [-30,-74]){
   piece(cube,0x298d9d,s*12,-.01,mid,5,.07,33,0,0,0,base,shine);
   solid(12*s,mid,5.5,33.6);
   for(const edge of [9.4,14.6]){
    box(cream,s*edge,.19,mid,.48,.4,34);
    box(ink,s*edge,.42,mid,.55,.08,34);
    for(let k=-16;k<=16;k+=4){
     box(cream,s*edge,.7,mid+k,.52,.7,.52);
     trim(bronze,s*edge,1.07,mid+k,.58,.1,.58);
    }
    box(bronze,s*edge,.93,mid,.1,.095,32);
   }
   for(const z of [mid-16.75,mid+16.75])box(cream,12*s,.2,z,5.4,.42,.45);
   for(let i=0;i<58;i++)trim(0x81cecb,s*(10+((i*17)%39)/10),.035,mid-16+(i*13%32),.13+i%4*.16,.01,.05);
  }
  for(let j=0;j<10;j++){
   const z=-12-9*j;
   pier(18*s,z,6,.92);
   if(j<9)piece(arch,cream,18*s,5.9,z-4.5,4.5,3.35,5,PI/2);
  }
  for(let j=0;j<6;j++){
   const z=-18.5-13.6*j,x=32*s,h=12.5+j%3*1.5,c=[brick,pine,0x447489][(j+(s+1))%3];
   box(j%2?0xebd6a5:cream,x,h/2,z,14,h,13.45);solid(x,z,14,13.45);
   for(const k of [-1,1]){
    box(c,x+k*3.6,h+1.4,z,8.7,.46,14.5,0,-k*.39);
    trim(bronze,x+k*7.5,h,z,.22,.3,14.6);
   }
   for(const y of [.5,4.4,8.4,h-.3])box(ink,24.9*s,y,z,.4,.28,13.5);
   for(let k=-1;k<=1;k++){
    const a=z+k*4;
    box(ink,24.88*s,2.2,a,.32,4,3.3);
    for(let f=0;f<2;f++){
     const yy=6.4+f*3.9;
     box(0x284958,24.72*s,yy,a,.21,2.7,2.25);
     trim(glass,24.57*s,yy,a,.12,2.4,2);
     trim(bronze,24.46*s,yy,a,.13,2.4,.09);
     trim(cream,24.45*s,yy+.28,a,.12,.1,2.3);
     trim(cream,24.38*s,yy-1.4,a,.8,.18,2.6);
    }
   }
   for(let k=0;k<12;k++)trim(k%2?c:cream,23.4*s,4.2,z+(k-5.5)*1.03,3.5,.15,1.03,0,s*.28);
  }
  box(pine,21.3*s,9.55,-52.5,7.6,.32,82);
  box(bronze,17.55*s,9.8,-52.5,.35,.6,82);
 }
 for(const f of fixtures){
  const x=f.x-550,z=f.z+1250,s=f.side;
  owner={...f,pose:initial(f),parts:[],solid:block(f.x,f.z,f.w,f.d)};
  objects.set(f.id,owner);
  if(f.kind==='tree'){
   box(limestone,x,.38,z,3,.76,3);
   piece(column,0x694730,x,2.1,z,.46,3.6,.46);
   piece(crown,0xe2e5d6,x,0,z,1,1,1,z*.73,0,0,base,foliage);
   for(const h of [.13,.62,.82])box(h===.62?pine:limestone,x,h,z,3.11,.115,3.11);
   for(let i=0;i<42;i++){
    const a=i*2.4,xx=x+1.18*sin(a),zz=z+1.18*cos(a);
    piece(ball,0x45613e,xx,.92+.085*sin(i),zz,.56,.39,.48,0,0,0,detail);
    for(let k=0;k<5;k++)piece(ball,i%3?0xb65356:0xe2ad5a,xx+.092*sin(k*1.26),1.1+.093*sin(i),zz+.092*cos(k*1.26),.14,.11,.14,0,0,0,detail);
   }

  }else if(f.kind==='lamp'){
    box(ink,x,2.35,z,.15,4.7,.15);
    piece(column,bronze,x,.45,z,.5,.9,.5);
    trim(ink,x-.38*s,4.52,z,.98,.12,.13);
    const lx=x-.76*s;
    piece(column,0xebce73,lx,4,z,.58,.8,.58);
    for(const y of [3.58,4.42])trim(ink,lx,y,z,.6,.09,.6);
  }else{
   trim(ink,x,.38,z,1.35,.76,2.8);
   for(let a=0;a<6;a++)piece(ball,f.tint,x,.9,z-1+a*.4,.54,.55,.56,0,0,0,detail);
  }
 }
 owner=null;
 // Stone transfer arch, fluted supports and a suspended amber keystone.
 for(const s of [-1,1]){
  pier(s*10,-18,7,1.65);
  box(ink,s*10,7,-18,2.6,.62,2.6);
  box(bronze,s*10,8,-18,1.3,1.6,1.4);
 }
 for(const [r,c] of [[10,cream],[9.25,pine],[8.78,gold]])piece(arch,c,0,7,-18,r,r*.78,r);
 box(bronze,0,14,-17.1,1.5,1.5,.35,0,PI/4);
 trim(sea,0,14,-16.89,1,1,.08,0,PI/4);
 // Market rotunda. Ribs meet a lantern above a 60 m wide open hall.
 const dome=new T.SphereGeometry(1,4,12,0,tau/24,0,PI/2);
 const rib=new T.TorusGeometry(1,.012,5,20,PI/2);
 for(let i=0;i<24;i++){
  const a=tau*i/24;
  piece(dome,[0x31888b,0x57aba4,0x277888,0x78b6af][i%4],0,12,-148,30,21,30,a,0,0,base,shine);
  piece(rib,bronze,0,12,-148,30.2,21.25,30.2,a);
  if(i%12===0)continue;
  const x=30*sin(a),z=-148+30*cos(a);
  pier(x,z,12,1.45);
  if(i!==11&&i!==23){
   const t=a+PI/24;
   piece(arch,cream,29.75*sin(t),8.2,-148+29.75*cos(t),3.94,3,6,t);
  }
 }
 for(const [h,r,c] of [[12,30.2,ink],[12.6,30.4,gold],[22.5,26.25,bronze],[30.2,15.25,bronze]]){
  const hoop=new T.Mesh(new T.TorusGeometry(r,.23,6,80),new T.MeshStandardMaterial({color:c}));
  hoop.rotation.x=PI/2;hoop.position.set(0,h,-148);base.add(hoop);
 }
 for(const [h,r,l,c] of [[33,11,1,pine],[35,8,4,glass],[37,10,.6,bronze],[40,1,6,gold]])piece(column,c,0,h,-148,r,l,r);
 for(const s of [-1,1]){
  for(const z of [-127,-138,-149,-160,-170]){
   const x=13*s;
   box(ink,x,.6,z,4,1.2,6);solid(x,z,4,6);
   for(const a of [-1,1])for(const b of [-1,1])box(bronze,x+a*1.86,2,z+b*2.85,.14,4,.14);
   for(let j=0;j<10;j++)trim(j%2?cream:(z%2?brick:sea),x,4,z+(j-4.5)*.68,4.5,.18,.68,0,s*.15);
  }
 }
 for(const {g,parent,mat,rows} of batches.values()){
  const m=new T.InstancedMesh(g,mat,rows.length);
  m.userData.ids=[];
  rows.forEach(([matrix,color,obj],i)=>{
   m.setMatrixAt(i,matrix);m.setColorAt(i,color);
   if(obj){
    m.userData.ids[i]=obj.id;
    obj.parts.push({m,i,local:new T.Matrix4().makeTranslation(550-obj.x,0,-1250-obj.z).multiply(matrix)});
   }
  });
  m.castShadow=parent!==detail&&g!==crown;m.receiveShadow=true;m.computeBoundingSphere();m.matrixAutoUpdate=false;parent.add(m);
 }
 function apply(obj,p){
  if(!allowed(obj,p,obj.solid))return false;
  update(obj,p);
  return true;
 }
 // Validate the complete proposed layout before changing any instances.
 function restore(changes){
  const movable=new Set([...objects.values()].map(o=>o.solid));
  const obstacles=blocks.filter(b=>!movable.has(b));
  const next=new Map([...objects.values()].map(o=>[o,initial(o)]));
  if(!Array.isArray(changes)||changes.length>objects.size)return false;
  const seen=new Set();
  for(const row of changes){
   const obj=objects.get(row?.id);
   if(!obj||seen.has(obj))return false;
   seen.add(obj);
   const {x,z,y=height(x,z),yaw,scale}=row;
   next.set(obj,{x,y,z,yaw,scale});
  }
  for(const [obj,p] of next){
   if(!allowed(obj,p,null,obstacles))return false;
   obstacles.push([p.x,p.z,...footprint(obj,p)]);
  }
  for(const [obj,p] of next)update(obj,p);
  return true;
 }
 function update(obj,p){
  const transform=new T.Matrix4().makeRotationY(p.yaw*Math.PI/180)
   .scale(new T.Vector3().setScalar(p.scale)).setPosition(p.x-550,p.y-floorY,p.z+1250);
  const dirty=new Set();
  for(const {m,i,local} of obj.parts){
   m.setMatrixAt(i,new T.Matrix4().multiplyMatrices(transform,local));
   dirty.add(m);
  }
  for(const m of dirty){m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere()}
  moveBlock(obj.solid,p.x,p.z,...footprint(obj,p));
  obj.solid.bottom=p.y;
  obj.pose={...p};
 }
 return {base,detail,objects,apply,restore};
}
