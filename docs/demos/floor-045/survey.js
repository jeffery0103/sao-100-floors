// MIT · F045. Partition each terrain triangle once. Every polygon is
// [east,elevation,south]; clipping interpolates the survey plane in 3D.
import {isRidge,cell,roads,trunks,branches,gorgeEdges,waterColors,channels,profiles,basins} from './map.mjs';
import {paving} from './districts.js';
const {sin,cos,PI,floor,abs,hypot}=Math;
const eps=1e-7;

function split(poly,f){
 const inside=[],outside=[];
 let a=poly.at(-1),u=f(a);
 for(const b of poly){
  const v=f(b);
  if(u*v<0){
   const p=a.map((k,i)=>k+(b[i]-k)*u/(u-v));
   inside.push(p);outside.push(p);
  }
  if(v>=0)inside.push(b);
  if(v<=0)outside.push(b);
  a=b;u=v;
 }
 return [inside,outside];
}
function cut(poly,mask){
 const planes=[];
 for(const f of mask.planes){
  let lo=Infinity,hi=-Infinity;
  for(const p of poly){
   const v=f(p);lo=Math.min(lo,v);hi=Math.max(hi,v);
  }
  if(hi<=eps)return [null,[poly]];
  if(lo< -eps)planes.push(f);
 }
 const rest=[];
 for(const f of planes){
  const [a,b]=split(poly,f);
  if(a.length<3)return [null,[...rest,poly]];
  if(b.length>=3)rest.push(b);
  poly=a;
 }
 return [poly,rest];
}
function cover(poly,masks,paint,dry){
 let todo=[poly];
 for(const mask of masks){
  const next=[];
  for(const part of todo){
   const [hit,miss]=cut(part,mask);
   if(hit)paint(hit,mask);
   next.push(...miss);
  }
  todo=next;
  if(!todo.length)break;
 }
 for(const part of todo)dry(part);
}
function add(index,points,color,axis,y){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
 const planes=points.map(([x,z],i)=>{
  const [a,b]=points[(i+1)%points.length],L=hypot(a-x,b-z);
  return p=>((a-x)*(p[2]-z)-(b-z)*(p[0]-x))/L;
 });
 const item={planes,color,axis,y};
 for(let i=floor(Math.min(...xs)/cell);i<=floor(Math.max(...xs)/cell);i++)
 for(let j=floor(Math.min(...zs)/cell);j<=floor(Math.max(...zs)/cell);j++){
  const k=i*1000+j;
  if(!index.has(k))index.set(k,[]);
  index.get(k).push(item);
 }
}
function path(index,e,color){
 const [x,z,u,v,w]=e;
 const t=Math.atan2(v-z,u-x),pts=[];
 for(const [a,b,h] of [[x,z,PI/2],[u,v,-PI/2]]){
  for(let i=0;i<=10;i++){
   const r=t+h+i*PI/10;
   pts.push([a+cos(r)*w/2,b+sin(r)*w/2]);
  }
 }
 add(index,pts,color,channels.get(e)||profiles.get(e));
}
export function survey(tri,quad){
 const rivers=new Map(),streets=new Map(),reserve=new Map();
 // Dedicated structures own their walkable surfaces, including the sluice
 // stairs, maintenance apron, ferry stair and central market promenade.
 for(const [x,z,u,v] of [[592.5,-569,597.5,-552],[580,-575.5,597.5,-569],
  [-875,1546.1,-854,1553.9],[504,-1443,596,-1231]]){
  add(reserve,[[x,z],[u,z],[u,v],[x,v]],null);
 }
 for(const {x,z,w,d,y} of basins)add(rivers,Array.from({length:192},(_,i)=>[x+w*cos(i*PI/96),z+d*sin(i*PI/96)]),waterColors.main,null,y);
 for(const e of trunks)if(!gorgeEdges.has(e))path(rivers,e,waterColors.main);
 for(const e of branches)path(rivers,e,waterColors.branch);
 for(const e of [...roads].sort((a,b)=>b[4]-a[4]))if(!isRidge(e))path(streets,e,paving(e));
 function face(p,c){
  for(let j=2;j<p.length;j++)tri(p[0],p[j-1],p[j],c);
 }
 function walls(poly,planes,bottom,top,c,all){
  let a=poly.at(-1);
  for(const b of poly){
   if(hypot(a[0]-b[0],a[2]-b[2])>eps&&planes.some(f=>abs(f(a))<eps&&abs(f(b))<eps)){
    // Subtract only covered intervals. At a tributary mouth, testing a
    // whole bank by its midpoint can remove a wall or leave a spur in water.
    let spans=[[0,1]];
    for(const m of all){
     if(m.planes===planes)continue;
     let l=0,r=1;
     for(const f of m.planes){
      const u=f(a),v=f(b);
      if(u<=eps&&v<=eps){r=0;break}
      if(u<=eps)l=Math.max(l,u/(u-v));
      if(v<=eps)r=Math.min(r,u/(u-v));
      if(r<=l)break;
     }
     // Earlier masks own the shared surface. Close any exposed seam
     // against a lower tributary, splitting exactly at its weirs.
     if(r>l&&c===0x887962&&all.indexOf(m)>all.findIndex(q=>q.planes===planes)){
      const at=t=>a.map((n,k)=>n+t*(b[k]-n)),axis=m.axis;
      const s=t=>axis?.at(at(t)[0],at(t)[2]);
      const ends=[l,r];
      if(axis)for(const row of axis.cuts){
       const t=(row.s-s(0))/(s(1)-s(0));
       if(t>l&&t<r)ends.push(t);
      }
      ends.sort((a,b)=>a-b);
      for(let i=1;i<ends.length;i++){
       const p=at(ends[i-1]),q=at(ends[i]);
       const h=axis?axis.level(s((ends[i-1]+ends[i])/2)):m.y,y=bottom(p)+.18;
       if(abs(y-h)>.001)quad(level(p,h),level(q,h),level(q,y),level(p,y),0x5fc7dc);
      }
     }
     if(r>l)spans=spans.flatMap(([s,t])=>[[s,Math.min(l,t)],[Math.max(r,s),t]].filter(([i,j])=>j-i>eps));
    }
    const at=t=>a.map((n,k)=>n+t*(b[k]-n));
    for(const [l,r] of spans){
     const p=at(l),q=at(r);
     quad(level(p,bottom(p)),level(q,bottom(q)),level(q,top(q)),level(p,top(p)),c);
    }
   }
   a=b;
  }
 }
 // Slice along a route's own axis. Clipping retains XZ and the original soil
 // elevation for foundations; only the profile supplies finished elevations.
 const level=(p,y)=>[p[0],y,p[2]];
 function slices(poly,a,water,visit){
  if(!a){visit(poly);return}
  const station=p=>a.at(p[0],p[2]);
  const lo=Math.min(...poly.map(station)),hi=Math.max(...poly.map(station));
  const rows=water?a.cuts:a.sections;
  let i=water?Math.max(0,rows.findLastIndex(p=>p.s<=lo+eps)):rows.indexOf(a.section(lo+eps));
  while(poly.length>=3){
   const row=rows[i],next=rows[++i],end=next&&(water?next.s:next.l);
   const cut=next&&end<=hi+eps;
   let part=poly;
   if(cut&&end<hi-eps)[part,poly]=split(poly,p=>end-station(p));
   if(row.kind==='step'&&a.width>8){
    // The extra boulevard width becomes a solid sloping stone shoulder.
    for(const sign of [-1,1]){
     const [lane,side]=split(part,p=>4-sign*((p[2]-a.z)*a.dx-(p[0]-a.x)*a.dz));
     if(side.length>=3)visit(side,{...row,kind:'cheek',end:row.y+row.rise});
     part=lane;
     if(!part.length)break;
    }
   }
   if(part.length>=3){
    visit(part,row);
    if(cut&&abs(row.y-next.y)>eps&&(water||row.kind==='step')){
     const edge=part.filter(v=>abs(station(v)-end)<eps);
     if(edge.length>=2){
      const p=edge[0],q=edge.at(-1);
      quad(level(p,row.y),level(q,row.y),level(q,next.y),level(p,next.y),water?0x5fc7dc:0xa88f73);
     }
    }
   }
   if(!cut||end>=hi-eps)break;
  }
 }
 return (x,z,a,b,c,d,soil)=>{
  const id=x/cell*1000+z/cell,water=rivers.get(id)||[],routes=streets.get(id)||[];
  if(!water.length&&!routes.length){quad(a,b,c,d,soil);return}
  for(const poly of [[a,b,c],[a,c,d]]){
   function groundPart(p,span){
    const bare=q=>{if(!span)face(q,soil)};
    if(!routes.length){bare(p);return}
    cover(p,reserve.get(id)||[],()=>{},unclaimed=>cover(unclaimed,routes,(part,m)=>{
     const axis=m.axis;
     slices(part,axis,false,(patch,row)=>{
      const deck=v=>row.y+(row.end-row.y)*Math.max(0,Math.min(1,(axis.at(v[0],v[2])-row.l)/(row.r-row.l)));
      const top=v=>level(v,deck(v));
      const bridge=row.kind==='bridge'||span;
      const step=row.kind==='step';
      face(patch.map(top),bridge?0xb59770:row.kind==='landing'?0xd6bf99:step?0xbba285:row.kind==='cheek'?0x92806c:m.color);
      walls(patch,m.planes,v=>span?deck(v)-.5:v[1]-.04,deck,bridge?0x866e57:0x95836b,routes);
      if(span)face(patch.map(v=>level(v,deck(v)-.5)),0x756455);
     });
    },bare));
   }
   cover(poly,water,(p,m)=>{
    slices(p,m.axis,true,(patch,row)=>{
     const y=row?.y??m.y;
     face(patch.map(v=>level(v,y)),m.color);
     // End the quay at a bridge opening, not at the old terrain above
     // the abutment. Never draw a transverse soil wall through a deck.
     const bank=q=>walls(q,m.planes,()=>y-.18,v=>v[1],0x887962,water);
     if(!routes.length)bank(patch);
     else cover(patch,routes,(q,r)=>walls(q,m.planes,()=>y-.18,
      v=>r.axis.level(r.axis.at(v[0],v[2]))-.5,0x887962,water),bank);
    });
    groundPart(p,true);
   },p=>groundPart(p,false));
  }
 };
}
