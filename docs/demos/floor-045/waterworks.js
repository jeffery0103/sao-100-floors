// MIT · AI-assisted · static waterworks, metres. No quest or encounter state.
import * as T from '../floor-041/three.module.min.js';
import {canopy,cliffRock} from './craft.js';
import {carvings} from './carvings.js';
import {courtSteps,gaugeY,freeboard,villageFloor,block,ground,galleryY,marshY,pierY,hallY,hallX,axisZ} from './map.mjs';

const {sin,cos,PI,hypot}=Math, tau=2*PI;
const chalk=0xdac9a6,stone=0x968c78,basalt=0x49565b,slate=0x32444b,
 iron=0x364248,brass=0xc59252,patina=0x397c77,oak=0x88563a,cedar=0xb58152,
 water=0x247a83,foam=0xaed9ce,reed=0x95844a,leaf=0x42734b;

// Seamless, deterministic mineral grain. Project by face in metres so a
// long wall doesn't stretch the relief of a short coping block.
function surfaces(){
 const n=256,data=new Uint8Array(n*n*4);
 let seed=45;
 const noise=Float32Array.from({length:n*n},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296));
 function sample(x,y,s){
  const u=Math.floor(x/s),v=Math.floor(y/s),a=x/s-u,b=y/s-v;
  const at=(i,j)=>noise[(i%(n/s))+n*(j%(n/s))];
  return (1-b)*((1-a)*at(u,v)+a*at(u+1,v))+b*((1-a)*at(u,v+1)+a*at(u+1,v+1));
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const k=4*(x+n*y),p=sample(x,y,32),q=sample(x,y,8),s=sample(x,y,2);
  const grain=129+48*p+32*q+22*s+24*noise[k/4]-(s<.13?45:0);
  data.set([grain,grain,grain,255],k);
 }
 const tex=new T.DataTexture(data,n,n);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
 function finish(roughness,metalness,bumpScale,scale){
  const m=new T.MeshStandardMaterial({map:tex,bumpMap:tex,roughnessMap:tex,bumpScale,roughness,metalness});
  m.onBeforeCompile=s=>{
   s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vec3 pos=(instanceMatrix*vec4(position,1.)).xyz;
    vec3 face=abs(normalize(mat3(instanceMatrix)*normal));
    vec2 plane=face.y>max(face.x,face.z)?pos.xz:face.x>face.z?pos.zy:pos.xy;
    vMapUv=plane*vec2(${scale});
    vBumpMapUv=vMapUv;
    vRoughnessMapUv=vMapUv;
   `);
  };
  m.customProgramCacheKey=()=>scale;
  return m;
 }
 const clock={value:0};
 const pool=new T.MeshStandardMaterial({roughness:.24,metalness:.15});
 // Low-amplitude mineral reflections. The surface height never changes.
 pool.onBeforeCompile=s=>{
  s.uniforms.waterTime=clock;
  s.vertexShader='varying vec3 waterP;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   waterP=(instanceMatrix*vec4(position,1.)).xyz;
  `);
  s.fragmentShader='varying vec3 waterP; uniform float waterTime;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 p=waterP.xz;
   vec2 waveP=p;
   p.x+=.31*sin(p.y*2.17+waterTime*.7)+.12*cos(p.y*4.46-waterTime*.83);
   p.y+=.37*sin(p.x*.48+waterTime*.49)+.14*cos(p.x*2.53);
   float a=sin(p.x*3.8+p.y*1.3+waterTime*.74+sin(p.y*4.));
   float b=sin(p.y*7.3-p.x*.83-waterTime*.48+sin(p.x*5.));
   float light=exp(-.006*dot(p-vec2(68.,-234.),p-vec2(68.,-234.)));
   diffuseColor.rgb*=.43+light*.69+.12*(a+b);
   diffuseColor.rgb+=vec3(.17,.26,.29)*smoothstep(1.5,2.,a+b)*(.25+.75*light);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   normal=normalize(normal+vec3(.06*a,.04*b,.05*b));
   vec3 toEye=normalize(cameraPosition-waterP);
   vec3 reflection=reflect(-toEye,normalize(vec3(.041*a,1.,.028*b)));
   vec2 oculus=waveP+reflection.xz*(62.-waterP.y)/max(.01,reflection.y)-vec2(68.,-234.);
   float gleam=1.-smoothstep(3.6,7.,length(oculus));
   diffuseColor.rgb+=vec3(.28,.45,.49)*gleam;
  `);
 };
 return {rock:finish(.97,.01,.055,'0.42,0.42'),metal:finish(.51,.62,.016,'0.7,1.7'),
  timber:finish(.86,.02,.038,'0.19,3.8'),
  pool,clock,
  pane:new T.MeshStandardMaterial({roughness:.16,metalness:.18,transparent:true,opacity:.53,depthWrite:false}),
  lamp:new T.MeshBasicMaterial(),dispose:()=>tex.dispose()};
}

export function buildWorks(scene){
 function relief(id){
  const [vertices,indices]=carvings[id],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices.map(n=>n*.0001),3));
  g.setIndex(indices);g.computeVertexNormals();return g;
 }
 const rockFace=cliffRock(42);
 const spoke=relief('spoke'),wedge=relief('wedge'),frond=relief('leaf');
 const materials=surfaces(),cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,10),
  ring=new T.TorusGeometry(1,.066,6,24),sphere=new T.SphereGeometry(.5,6,4);
 const stamp=new T.Object3D(),zones=[];
 let zone;
 function district(name,x,z,range){
  const group=new T.Group();group.name=name;scene.add(group);
  zone={group,x,z,range,batches:new Map()};zones.push(zone);
 }
 function part(shape,c,x,y,z,w,h,d,yaw=0,roll=0,pitch=0,finish){
  const mat=finish??([iron,brass,patina].includes(c)?'metal':[oak,cedar].includes(c)?'timber':
   c===water?'pool':'rock');
  const key=shape.id+mat;
  if(!zone.batches.has(key))zone.batches.set(key,{shape,mat,rows:[]});
  stamp.position.set(x,y,z);stamp.scale.set(w,h,d);
  if(yaw.isQuaternion)stamp.quaternion.copy(yaw);
  else stamp.rotation.set(pitch,yaw,roll,'YXZ');
  stamp.updateMatrix();
  zone.batches.get(key).rows.push([stamp.matrix.clone(),new T.Color(c)]);
 }
 const box=(...args)=>part(cube,...args),post=(...args)=>part(drum,...args);
 const ball=(...args)=>part(sphere,...args);
 function bar(c,a,b,w,d=w){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a));
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize());
  box(c,...a.map((n,i)=>(n+b[i])/2),w,v.length(),d,q);
 }
 function hoop(c,x,y,z,r,angle=0){part(ring,c,x,y,z,r,r,r,angle)}
 function wheel(x,y,z,r,angle=0){
  const point=(u,v,t=0)=>[x+u*cos(angle)+t*sin(angle),y+v,z-u*sin(angle)+t*cos(angle)];
  hoop(brass,x,y,z,r,angle);hoop(iron,x,y,z,r*.84,angle);
  for(let j=0;j<8;j++){
   const a=tau*j/8;
   part(spoke,patina,x,y,z,r,r,r,angle,a);
   part(spoke,brass,...point(0,0,r*.05),r*.88,r*.58,r*.23,angle,a);
   for(const s of [-1,1]){
    const lace=t=>point(r*(.27+.55*t)*cos(a+s*.32*sin(t*PI)),r*(.27+.55*t)*sin(a+s*.32*sin(t*PI)),r*.008);
    for(let k=0;k<10;k++)bar(brass,lace(k/10),lace((k+1)/10),r*.016);
   }
   ball(brass,...point(.85*r*cos(a),.85*r*sin(a),.085*r),r*.11,r*.11,r*.11);
  }
  hoop(brass,...point(0,0,r*.08),r*.221,angle);
  hoop(brass,...point(0,0,r*.048),r*.74,angle);
  for(let j=0;j<32;j++){
   const a=j*tau/32;
   box(iron,...point(r*.97*cos(a),r*.97*sin(a)),r*.066,r*.056,r*.143,angle,a);
  }
  bar(iron,point(0,0,-r*.72),point(0,0,r*.23),r*.34);
  bar(brass,point(.66*r,.42*r),point(.66*r,.42*r,r*.43),r*.1);
 }
 function lamp(x,y,z){
  for(const s of [-1,1]){
   post(brass,x,y+s*.43,z,.61,.092,.61);
   post(iron,x,y+s*.5,z,.47,.065,.47);
   post(brass,x,y+s*.57,z,.29,.076,.29);
   ball(brass,x,y+s*.64,z,.16,.21,.16);
  }
  part(drum,0xffcd82,x,y,z,.4,.81,.4,0,0,0,'lamp');
  for(let i=0;i<4;i++)post(iron,x+.23*cos(i*PI/2),y,z+.23*sin(i*PI/2),.05,.86,.05);
 }
 function barrel(x,y,z){
  post(oak,x,y+.4,z,.78,.8,.78);
  for(const h of [.15,.64,.8])post(iron,x,y+h,z,.81,.052,.81);
  post(slate,x,y+.83,z,.69,.02,.69);
  hoop(iron,x,y+.76,z,.37);
 }
 function skiff(x,y,z){
  for(let i=-8;i<=8;i++){
   const w=1.28-.013*i*i,h=.006*i*i,u=x+i*.54;
   box(i%2?oak:cedar,u,y+h,z,.545,.34,2*w);
   for(const s of [-1,1]){
    box(oak,u,y+h+.28,z+s*w,.56,.64,.11);
    box(brass,u,y+h+.64,z+s*w,.56,.08,.15);
   }
   if(i%4===0)box(cedar,u,y+h+.39,z,.42,.09,2*w);
  }
  for(let j=0;j<3;j++){
   const u=x+j*1.1-1;
   box(cedar,u,y+.95,z,1,1,1.32);
   for(const s of [-1,1])box(iron,u+s*.35,y+.96,z,.075,1.03,1.34);
   bar(oak,[u-.45,y+.51,z+.67],[u+.45,y+1.4,z+.67],.1);
  }
  bar(cedar,[x-3,y+.42,z-.95],[x+3.6,y+1.26,z-.95],.095);
 }
 district('澄階・玻璃水橋',550,-1286,310);
 // Turned sandstone shafts have recessed flutes and brass collars. Use the
 // same carved leaf at the plaza, the dry street and the rotunda.
 const shaft=new T.LatheGeometry([[.75,0],[.8,.055],[.78,.105],[.64,.15],[.63,.19],
  [.54,.225],[.52,.29],[.47,.77],[.51,.794],[.58,.821],[.58,.87],[.72,.93],[.82,.96],[.82,1]].map(([x,y])=>new T.Vector2(x,y)),20);
 function capital(x,y,z,r,h){
  part(shaft,0xb5a88e,x,y,z,r,h,r);
  for(const [k,w,c] of [[.09,1.65,patina],[.19,1.35,brass],[.79,1.14,brass],[.84,1.21,patina],[.944,1.63,brass]]){
   post(c,x,y+k*h,z,w*r,.055*r,w*r);
  }
  for(let i=0;i<8;i++){
   const a=i*PI/4,u=sin(a)*r,v=cos(a)*r;
   part(frond,i%3?patina:brass,x+.56*u,y+.825*h,z+.56*v,r*.91,h*.125,r,a,0,.21);
   post(0x99866c,x+.494*u,y+.532*h,z+.494*v,.053*r,h*.49,.053*r);
  }
 }
 function flowers(x,y,z,span,count){
  for(let j=0;j<count;j++){
   const a=j*2.4,r=Math.sqrt((j+.5)/count),u=x+cos(a)*span*r,v=z+.47*sin(a)*r;
   const h=.16+.19*(1+sin(j*53)),pink=[0xa04561,0xca796f,0xd6ad71,0x965479][j%4];
   bar(leaf,[u,y-.07,v],[u+.046,y+h,v],.019);
   for(const side of [-1,1])ball(j%2?0x42644d:0x688153,u+side*.081,y+h*.52,v,.22,.075,.124,0,side*.64);
   for(let k=0;k<5;k++){
    const b=k*tau/5;
    ball(pink,u+.046+.055*sin(b),y+h,v+.055*cos(b),.091,.066,.135,b,0,-.45);
   }
   ball(0xdca862,u+.046,y+h+.012,v,.068,.064,.068);
  }
 }
 // The vista stays open from the compass rose through the high central bay.
 const plaza=215.52,front=-1233;
 for(const x of [519,527,535,557,565,573]){
  const h=5.3;
  capital(x,plaza,front,1.18,h);
  block(x,front,1.92,1.92);
  box(chalk,x,plaza+h,front,2.06,.32,2.12);
  for(const s of [-1,1]){
   box(brass,x,plaza+h+.17,front+s*.88,2.14,.12,.3);
   bar(iron,[x,plaza+4.55,front],[x,plaza+4.55,front+s*1.44],.093);
   lamp(x,plaza+4,front+s*1.31);
  }
 }
 for(const x of [523,531,546,561,569]){
  const r=x===546?11:4,h=x===546?7:4;
  for(let k=0;k<19;k++){
   const a=PI*(k+.5)/19;
   // Keep the radial stones circular at the spring line.
   part(wedge,k===9?brass:chalk,x,plaza+5.37,front,r,r,4.35,0,a-PI/2);
   part(wedge,patina,x,plaza+5.37,front-.7,r*.963,r*.963,.53,0,a-PI/2);
   part(wedge,0xc8b48b,x,plaza+5.37,front-.81,r*.908,r*.908,.34,0,a-PI/2);
   ball(brass,x+.92*r*cos(a),plaza+5.37+.92*r*sin(a),front-.91,.19,.19,.12);
  }
  for(const sign of [-1,1]){
   const u=x+sign*r*.65;
   const drop=plaza+5.37+r*.53;
   bar(brass,[u,drop,front],[u,drop-h*.46,front],.038);
   lamp(u,drop-h*.46-.47,front);
  }
 }
 for(const x of [523,531,561,569]){
  box(stone,x,plaza+.36,front,5.62,.75,1.51);
  block(x,front,5.62,1.51);
  for(const h of [.16,.68,.82])box(h===.68?patina:chalk,x,plaza+h,front,5.78,.14,1.67);
  flowers(x,plaza+.88,front,2.54,39);
 }
 for(const side of [-1,1]){
  const x=546+side*10.76;
  // Suspended teal standards with a pointed hem and a gilded lozenge.
  bar(brass,[x,plaza+6,front-.96],[x-side*2.3,plaza+6,front-.96],.09);
  for(let j=0;j<20;j++){
   const u=x-side*(.24+j*.096),bottom=plaza+1.44+Math.abs(j-9.5)*.092;
   const v=front-.98+.082*sin(j*.84);
   box(j===0||j===19?brass:0x215460,u,(bottom+plaza+5.98)/2,v,.103,plaza+5.98-bottom,.084);
   box(brass,u,bottom+.25,v-.052,.103,.068,.029);
  }
  box(brass,x-side*1.15,plaza+3.91,front-1.13,.76,.76,.053,0,PI/4);
  box(patina,x-side*1.15,plaza+3.91,front-1.17,.58,.58,.054,0,PI/4);
  // Low rail across the overlooking bays. Leave the central avenue open.
  for(let j=0;j<9;j++){
   const u=side<0?536.4+j:556.1+j;
   if(side<0&&j>=3)continue;
   post(chalk,u,plaza+.62,-1231.58,.17,1.2,.17);
   post(brass,u,plaza+1.24,-1231.58,.22,.105,.22);
   if(j<(side<0?2:8))box(patina,u+.5,plaza+1.08,-1231.58,1.1,.12,.14);
  }
  block(side<0?537.4:560.1,-1231.58,side<0?2.1:8.1,.17);
 }
 box(0x5bb8c5,550,227.27,-1286,107.5,.68,5.69,0,0,0,'pane');
 skiff(551,227.61,-1286);
 for(const s of [-1,1])for(let i=0;i<5;i++){
  const x=550+s*(5+i*.51),h=225.1-.38*sin(i);
  bar(brass,[x,226.51,-1283],[x,h,-1283],.025);
  part(sphere,[0x70b4bb,0xe6ab5d,0x6094ad][i%3],x,h,-1283,.34,.45,.34,0,0,0,'pane');
  box(brass,x,h-.46,-1283,.07,.55,.04);
 }

 district('乾街・白堊石槽',-1000,-900,175);
 for(let i=-1;i<=1;i++){
  const x=-1000+i*12;
  for(let j=0;j<19;j++){
   const a=PI*(j+.5)/19;
   part(wedge,0xc8b598,x,villageFloor+3.52,-909.38,5,5,.9,0,a-PI/2);
   part(wedge,j===9?brass:patina,x,villageFloor+3.52,-909.2,4.77,4.77,.47,0,a-PI/2);
  }
  for(const sign of [-1,1]){
   capital(x+5.25*sign,villageFloor,-909.39,.79,3.64);
   for(let k=0;k<13;k++){
    const u=x+sign*(k*.39+.17);
    bar(leaf,[u,villageFloor+9.28,-908.68],[u+.05,villageFloor+8.1-.85*sin(k*2+i),-908.36],.03);
    for(let n=0;n<6;n++)ball(n%2?leaf:0x647a51,u+.072*sin(n*4),villageFloor+9.28-n*(.22+.16*sin(k*2+i)),-908.36,.23,.32,.12,0,sin(n*4));
   }
  }
 }
 for(const side of [-1,1]){
  const x=-1000+side*6;
  wheel(x,villageFloor+2.14,-905.89,.69,0);
  box(iron,x,villageFloor+2.14,-906.66,.24,.24,1.4);
  flowers(-1000+side*2.7,villageFloor+.79,-904.76,.68,13);
 }
 // East court. Two independent handwheels, float linkage and a survey desk.
 district('分水庭・側渠',590,-560,390);
 const bed=131.8;
 const stair=[{z:-552,y:127.16},...courtSteps,{z:-567,y:bed}];
 for(const [i,{z,y}] of stair.entries()){
  const next=stair[i+1]?.z??-569;
  box(chalk,595,y-3,(z+next)/2,5,6,z-next);
  for(const x of [592.6,597.4])box(stone,x,y+.06,(z+next)/2,.2,.25,z-next);
 }
 for(let i=0;i<9;i++){
  const x=581+i*2;
  box(i%2?stone:chalk,x,bed-3,-572,1.99,6,7);
 }
 box(basalt,581,bed-3.59,-566,14.2,6,5.1);
 box(stone,591.55,bed-3.25,-568.8,7.2,6.34,1.06);
 box(basalt,588,bed-3.4,-566,1.01,6.63,5.45);
 box(water,581,bed-.36,-566,14,.25,5);
 for(let i=0;i<14;i++){
  box(i%2?stone:chalk,574.5+i,bed-2.8,-563.39,.988,6.25,.33);
  box(patina,574.5+i,bed-.17,-563.17,.988,.24,.19);
 }
 block(581,-566,14.3,5.16);
 for(const x of [588,592])for(const z of [-571,-574])block(x,z,.26,.26);
 block(582,-570.7,.78,.78);
 for(const x of [574,588])box(chalk,x,bed-.2,-566,.5,2.5,5.2);
 for(const x of [582,586]){
  for(const s of [-1,1]){
   box(basalt,x+s*1.78,bed+.25,-568.6,.54,6,.86);
   box(brass,x+s*1.78,bed+3.23,-568.6,.72,.22,1.1);
  }
  for(let i=0;i<6;i++)box(i%2?oak:cedar,x,bed+.26+i*.33,-568.6,3.12,.32,.31);
  box(iron,x,bed+2.86,-568.6,4,.39,.72);
  post(brass,x,bed+2,-568.6,.17,4.8,.17);
  wheel(x,bed+1.65,-569.55,1.15,PI);
  for(let j=0;j<5;j++)box(chalk,x-1.4,bed+.36+j*.36,-568.95,.29,.066,.1);
 }
 // Cut brass mill spokes on the left and ladder rungs on the right.
 hoop(chalk,582,bed+2.87,-569.07,.29);
 for(let i=0;i<4;i++)bar(chalk,[582,bed+2.87,-569.07],[582+.29*cos(i*PI/2),bed+2.87+.29*sin(i*PI/2),-569.07],.046);
 for(let i=0;i<6;i++)box(chalk,586,bed+2.54+i*.13,-569.03,.42,.044,.1);
 for(const x of [585.8,586.2])box(chalk,x,bed+2.88,-569.03,.05,.83,.1);
 box(iron,584,bed+3.55,-568.6,9,.26,.73);
 bar(brass,[584,bed+3.55,-568.6],[584,bed+1.1,-565],.14);
 post(cedar,584,bed+.48,-565,.75,1.23,.75);
 post(chalk,584,bed+.95,-565,.79,.17,.79);
 barrel(582,bed,-570.7);
 for(const x of [588,592])for(const z of [-571,-574]){
  box(oak,x,bed+1.85,z,.24,3.7,.24);
  box(brass,x,bed+.24,z,.32,.19,.32);
 }
 for(const s of [-1,1])box(patina,590,bed+4,-572.5+s*.99,5.6,.18,2.22,0,0,s*.32);
 box(cedar,590,bed+1,-572,.92,.15,2.9);block(590,-572,1,3);
 for(const z of [-573,-571])box(oak,590,bed+.5,z,.76,1,.23);
 for(const s of [-1,1]){
  box(0xe6d7b3,590,bed+1.09,-572+s*.31,.8,.028,.59);
  for(let i=0;i<6;i++)box(0x76604e,590,bed+1.108,-572+s*.31+(i-2.5)*.077,.6,.01,.014,0,0,0);
 }
 for(let i=0;i<2;i++)post(iron,590,bed+1.16,-571.8+i*.59,.15,.12,.15);
 lamp(588,bed+2.8,-571);

 // Counterweights and open service frame for the mill race.
 for(const x of [580.25,583.86,587.8]){
  for(const z of [-568.39,-566.22])post(iron,x,bed+2.11,z,.18,4.4,.18);
  for(const h of [2.42,3.8,4.12])box(brass,x,bed+h,-567.38,.19,.13,2.52);
  for(const k of [-1,1]){
   const z=-566.82+k*.23;
   bar(iron,[x,bed+4.1,z],[x,bed+1.45,z],.04);
  }
  post(basalt,x,bed+1,-566.82,.55,1.2,.55);
  for(const h of [.54,1.39])post(brass,x,bed+h,-566.82,.61,.1,.61);
 }
 for(let i=0;i<17;i++){
  const x=580.65+i*.96;
  box(i%4?stone:chalk,x,bed+.24,-575.36,.94,.48,.39);
  post(patina,x,bed+.8,-575.36,.073,1.13,.073);
 }
 box(brass,588.32,bed+1.32,-575.36,15.86,.102,.126);
 for(const z of [-574,-571]){
  for(let i=0;i<4;i++)box(i%2?brass:oak,590,bed+3.41+i*.094,z,4.5-i*.14,.089,.38);
  for(const sign of [-1,1]){
   bar(oak,[590+sign*1.96,bed+2.55,z],[590+sign*1.1,bed+3.55,z],.16);
  }
 }
 for(let j=0;j<2;j++){
  const z=-571.15-j*.23;
  post(j?brass:iron,590.1,bed+1.27,z,.18,.34,.18);
  post(cedar,590.1,bed+1.45,z,.12,.066,.12);
 }
 for(const x of [589.77,590.23])box(cedar,x,bed+1.16,-573.04,.063,.12,.87);
 box(oak,590,bed+1.12,-573.04,.42,.061,.87);
 // The village waypoint stays on the warehouse street. Its east end reaches
 // the actual lake edge, where three pale steps descend to the mooring.
 district('蘆灣・船階',-862,1550,280);
 block(-869,1552.72,5,2.84);
 // The quay stops at the ferry. Only mooring piles extend into open water.
 for(const z of [1546.5,1553.5]){
  post(oak,-854.4,9.89,z,.46,3.18,.46);
  post(brass,-854.4,11.52,z,.51,.13,.51);
 }
 for(let i=0;i<4;i++){
  const x=-854.9+i*.86;
  box(cedar,x,10.46-i*.24,1550,1, .32,4.3);
  for(const s of [-1,1])post(oak,x,9.16-i*.12,1550+s*1.94,.23,2.57-i*.24,.23);
 }
 for(let j=0;j<42;j++){
  const x=-874.75+j*.5,y=pierY(x);
  box(j%3?stone:chalk,x,y-1.21,1550,.5,2.42,7.8);
  if(j%4===0)for(const s of [-1,1]){
   post(oak,x,y-.29,1550+3.76*s,.33,2.43,.33);
   post(brass,x,y+.78,1550+3.76*s,.38,.14,.38);
  }
 }
 skiff(-850,10-freeboard+.08,1544.45);
 for(const s of [-1,1])for(let i=0;i<10;i++){
  const t=i/10;
  const rope=u=>[-858+s*3+u*(7+s),11.47-(.93+freeboard)*u-(s<0?.12:.73)*sin(u*PI),1546.24-.6*u];
  bar(cedar,rope(t),rope(t+.1),.063);
 }
 for(let i=0;i<45;i++){
  const z=1533+i*.53;
  if(z>1542&&z<1556)continue;
  for(let j=0;j<9;j++){
   const x=-864.2+2.1*sin(i*.69)+.26*j;
   bar(j%2?reed:leaf,[x,10-freeboard-.14,z],[x+.35*sin(j),11.1+.8*cos(j*i)**2,z+.2],.055,.086);
  }
 }
 for(let j=0;j<5;j++){
  const x=-871+j*1.05;
  for(let i=0;i<18;i++)bar(reed,[x+.31*sin(i*2),11.57+.31*cos(i*2),1551.2],
   [x+.38*sin(i*2),11.58+.36*cos(i*2),1554.4],.095);
  for(const z of [1551.8,1553.68])hoop(oak,x,11.57,z,.38);
 }
 for(const z of [1546,1554])for(const x of [-873,-866]){
  post(oak,x,13.36,z,.38,6.2,.38);
  post(brass,x,15.77,z,.46,.32,.46);
  lamp(x,15,z);
 }
 for(const s of [-1,1]){
  box(patina,-869.5,16.9,1550+s*2.3,9,.21,5,0,0,s*.36);
  box(brass,-869.5,16.04,1550+s*4.61,9,.17,.17);
 }
 box(brass,-869.5,17.79,1550,9.4,.19,.27);
 for(const x of [-873,-866]){
  box(oak,x,15.9,1550,.3,.36,9.45);
  for(const s of [-1,1]){
   bar(cedar,[x,14.5,1550+s*4],[x,15.93,1550+s*2.38],.25);
   bar(brass,[x,15.96,1550+s*4],[x,17.68,1550],.15);
  }
 }
 for(let j=0;j<25;j++){
  const x=-873.78+j*.355;
  for(const s of [-1,1])box(patina,x,17.05,1550+s*2.31,.088,.11,5,0,0,s*.36);
 }
 for(const x of [-862.3,-857.2]){
  post(oak,x,11.53,1545.9,.46,3.9,.46);
  for(let i=0;i<7;i++)part(ring,cedar,x,12.2+i*.067,1545.9,.26,.26,.48,0,0,PI/2);
  lamp(x,13.99,1545.9);
 }
 bar(cedar,[-862.3,13.25,1545.9],[-857.2,13.25,1545.9],.11);
 for(let j=0;j<16;j++){
  const x=-861.96+j*.284;
  for(const s of [-1,1])bar(j%3?cedar:oak,[x,13.25,1545.9],[x+s*.41,12.29-.35*sin(j*.29),1545.9],.026);
 }

 district('溪谷・舊石堤',-823,1100,540);
 for(let i=0;i<320;i++){
  const z=940.5+i,y=marshY(z),dy=marshY(z+.5)-marshY(z-.5);
  box(i%4?stone:basalt,-821,y-.6,z,4.7,1.2,hypot(1,dy),0,0,-Math.atan(dy));
  for(let k=0;k<3;k++)box((k+i)%3?oak:cedar,-833,y-.11+dy*(k-1)/3,z+(k-1)/3,4.2,.22,.325,0,0,-Math.atan(dy));
  if(i%4===0)for(const x of [-835,-831]){
   post(oak,x,y-.55,z,.24,3.38,.24);
   if([940,1030,1150,1259].every(a=>Math.abs(z+2-a)>3.5)&&i<316)
    bar(cedar,[x,y+.93,z],[x,marshY(z+4)+.93,z+4],.095);
  }
  if(i%12===0){
   post(basalt,-818.45,y-.15,z,1.25,2.45,1.25);
   post(chalk,-818.45,y+.48,z,1.27,.14,1.27);
   post(stone,-818.45,y+1.08,z,1.48,.22,1.48);
   for(let j=0;j<9;j++)ball(0x566850,-819.09,y+.11+.12*sin(j),z-.28+j*.07,.1,.14,.13);
  }
 }
 for(const z of [940,1030,1150,1259])for(let j=-3;j<=3;j++){
  const b=z+j*.5;
  box(j%2?cedar:oak,-827,marshY(b)-.125,b,7.95,.28,.48);
 }
 // Reed fringes grow from the wet edge, with gaps at plank crossings.
 for(let i=0;i<360;i++){
  const z=945+(i*47.31)%306;
  if([1030,1150].some(b=>Math.abs(z-b)<3))continue;
  const x=i%3?-828.2+1.55*sin(i*2.4):-816+2.2*cos(i);
  const y=ground(x,z)+.2;
  for(let j=0;j<5;j++){
   const u=x+.21*j,v=z+.35*sin(i+j),h=.61+.88*cos(i*3.4+j)**2;
   const a=[u,y-.24-freeboard,v],b=[u+.31*sin(i+j),y+h,v+.16];
   bar(j%2?reed:leaf,a,b,.038,.074);
   if(j===2)post(oak,b[0],b[1],b[2],.085,.32,.085);
  }
  if(i%5===0)ball(0x6c844d,x,y+.088,z,.94,.05,.64);
 }
 for(const z of [1018,1108,1198]){
  // Maintenance well, grating, ladder and recessed fork diagram.
  const x=-818,y=marshY(z);
  post(basalt,x,y-.31,z,3.18,1.86,3.18);
  post(slate,x,y+.64,z,2.69,.06,2.69);
  for(let j=-5;j<=5;j++)box(iron,x+j*.23,y+.72,z,.095,.13,2*Math.sqrt(1.78-(j*.23)**2));
  for(let i=0;i<2;i++)box(brass,x-1.54,y+.85,z+(i-.5)*.74,.1,1.87,.1);
  for(let i=0;i<5;i++)box(iron,x-1.55,y+.26+i*.32,z,.1,.09,.84);
  box(chalk,x-2.52,y+.027,z,1.65,.05,2.12);
  for(const s of [-1,0,1])bar(slate,[x-2.52,y+.06,z+.16],[x-2.52+s*.6,y+.06,z-.75],.052);
  box(slate,x-2.52,y+.06,z+.54,.052,.03,.82);
 }
 // Fringes of alder, cut bank and an old hoist by the grated well.
 const alder=canopy(12);
 materials.alder=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89});
 for(let i=0;i<40;i++){
  const z=954+(i*19.81)%273,x=i%2?-843-6*sin(i*.53):-783-5*cos(i);
  const y=ground(x,z),h=1.19+.52*sin(i*4);
  post(oak,x,y+1.55*h,z,.33*h,3.5*h,.33*h);
  part(alder,0xd4e2c8,x,y,z,h*1.27,h,1.5*h,i,0,0,'alder');
  for(let j=0;j<4;j++){
   const v=z+2.53*j,u=i%2?-828.43+1.25*cos(i*j):-792+sin(j+i);
   part(rockFace,j%2?0x657261:0x6e7169,u,ground(u,v)-.27,v,2.43,1.6+sin(j*1.38),3.74,i+.43*j);
  }
 }
 for(const z of [1018,1108,1198]){
  const y=marshY(z);
  for(const s of [-1,1]){
   post(patina,-817,y+1.87,z+s*1.57,.25,4.77,.25);
   for(const h of [.31,2.85,3.96])post(brass,-817,y+h,z+s*1.57,.37,.13,.37);
   bar(iron,[-817,y+2.93,z+s*1.57],[-819,y+3.9,z],.15);
  }
  box(oak,-818,y+4,z,3.91,.27,.32);
  hoop(brass,-819,y+3.9,z,.38);
  bar(iron,[-819.31,y+3.93,z],[-819.31,y+1.59,z],.049);
  hoop(brass,-819.31,y+1.42,z,.16);
  lamp(-817,y+3.54,z+1.81);
 }
 for(let i=0;i<80;i++){
  const z=942+i*3.89;
  if([1030,1150,1259].some(v=>Math.abs(z-v)<2.4))continue;
  const y=marshY(z);
  for(const x of [-822.97,-819.02]){
   box(basalt,x,y+.052,z,.21,.11,1.9);
   for(const s of [-1,1])post(brass,x,y+.121,z+.71*s,.098,.038,.098);
  }
 }
 const liftGauge=gaugeY-10.59;
 // Downstream inspection spur. The viewer stands clear of the staff.
 for(let i=0;i<20;i++){
  box(i%3?oak:cedar,-821,10.48+liftGauge,1260.25+i*.5,3,.22,.483);
  if(i>2)box(i%3?cedar:oak,-820.75+i*.45,10.47+liftGauge,1268.5,.436,.24,3);
 }
 for(const x of [-819,-815]){
  box(cedar,x,11.34+liftGauge,1263.9,2,.19,.22);
 }
 for(const x of [-822.42,-819,-815.5,-812.1]){
  post(basalt,x,10.1+liftGauge,1269.91,.36,3.14,.36);
  post(brass,x,11.68+liftGauge,1269.91,.44,.13,.44);
 }
 box(cedar,-817.25,11.42+liftGauge,1269.91,10.47+liftGauge,.14,.17);
 // Seven short readings and the long rub mark on the downstream face.
 box(basalt,-815,10.67,1263.87,2.8,2.66,.45);
 for(let i=0;i<7;i++)box(chalk,-815.91+i*.3,10.51+.04*sin(i),1264.11,.09,.38,.05);
 box(cedar,-815,11.01,1264.12,2.48,.074,.04);
 box(foam,-815,11.27,1264.12,2.66,.037,.042);

 // East portal. The side of the curtain is always open; no switches.
 district('塔北・瀑幕側階',185,axisZ,380);
 const portal=zone.group;
 const Z=axisZ;
 for(let j=0;j<23;j++){
  const x=177.5+j;
  const t=Math.max(0,x-194)/6,y=galleryY(x)+t*(ground(200,Z)+.52-45.5);
  const slope=Math.atan(t*(ground(200,Z+1)-ground(200,Z)));
  box(j%3?chalk:stone,x,y-.36,Z,.999,.72,6.25,0,0,-slope);
  box(basalt,x,y-2.37,Z,1,3.77,5.94,0,0,-slope);
 }
 for(const s of [-1,1]){
  const z=Z+s*2.86;
  for(let i=0;i<6;i++){
   const x=179+i*3;
   post(basalt,x,45.45,z,.4,2.56,.4);
   hoop(brass,x,46.51,z,.29);
   if(i<5)for(let k=0;k<6;k++){
    const at=t=>[x+3*t,46.49-.21*sin(t*PI),z];
    bar(cedar,at(k/6),at((k+1)/6),.085);
   }
  }
  for(let j=0;j<10;j++){
   box(j%3?basalt:stone,171,45+j*1.48,Z+s*4.38,22,1.475,1.5);
  }
  for(let j=0;j<9;j++)box(j%2?chalk:stone,182,43.6+j*.93,Z+s*3.48,3,.91,1.08);
  lamp(183.66,48.45,Z+s*3.39);
 }
 function arch(x,y,z,r,depth){
  for(let j=0;j<19;j++){
   const a=PI*(j+.5)/19;
   const roll=PI/2-a;
   part(wedge,j===9?brass:j%3?0xb8aa8f:stone,x,y,z,r,r,depth/.31,PI/2,roll);
   for(const sign of [-1,1]){
    const side=x+sign*depth*.5;
    if(x===182||x===100)part(wedge,patina,side,y,z,r*1.027,r*1.027,.28,PI/2,roll);
    part(wedge,j===9?brass:0xbfa986,side+sign*.038,y,z,r*.984,r*.984,.31,PI/2,roll);
    ball(brass,side+sign*.091,y+r*sin(a),z+r*cos(a),.122,.146,.146);
   }
  }
 }
 arch(182,51.5,Z,3.48,3.23);
 box(basalt,171,58.25,Z,22,4.7,9.5);
 // Close the vertical cut above the lintel with the same layered rock
 // as the flanks. Do not extrude a staircase of masonry up the waterfall.
 for(let j=0;j<8;j++){
  const x=173-j*4.65,y=58+j*6.15;
  for(let k=-1;k<=1;k++){
   part(rockFace,j%2?0x646660:0x74716a,x+sin(j+k),y,Z+4*k,12,11,9,.17*k+j*.4);
  }
 }
 for(let j=-4;j<=4;j++){
  const h=3.8+2.9*cos(j*.36);
  part(rockFace,basalt,180.7,56.6+h/2,Z+j,4.38,h*1.45,4.05,j*.76);
  for(let n=0;n<4;n++)ball(leaf,181.5,56.6+h-.43*n,Z+j+.28*sin(n+j),.61,.86,.7);
 }
 // Weathered buttresses close the north cheek against the cut bank.
 for(let i=0;i<11;i++){
  const z=Z-6-i*1.28,h=12+5*sin(i*.78)+i*.89;
  for(let k=0;k<4;k++)part(rockFace,i%3?0x626e67:basalt,179+cos(i+k)*1.48,42+h*(k+.4)/4,z,6.55,h*.53,4.5,i*.41+k);
   for(let k=0;k<3;k++){
    const u=182+k*1.4+sin(i*4+k),v=z-1+cos(i*k);
    part(rockFace,k%2?0x66766a:basalt,u,ground(u,v)-.48,v,2.4+sin(i*4+k),3+sin(i*.87+k),2.15,i*.31);
   }
  for(let k=0;k<7;k++)ball(k%3?leaf:0x597541,180+cos(i)+k*.24,41.85+h,z+.68*sin(k),1.3,.73+.55*cos(k+i),1.41);
 }
 for(let i=0;i<7;i++)box(chalk,183.6,46.4+i*.19,Z-3.49,.1,.068,.54);
 for(const s of [-1,1])box(brass,183.61,46.97,Z-3.49+s*.26,.11,1.48,.07);

 district('檢修廊・攔網室',136,Z,210);
 const gallery=zone.group;
 for(let j=0;j<82;j++){
  const x=96.5+j,y=galleryY(x),room=x>106&&x<126,w=room?9:5.92;
  box(basalt,x,y+10.6,Z,1.001,1.1,w*2+.8);
  if(x<130||x>=169)box(j%3?stone:basalt,x,y-.57,Z,.998,1.14,w*2);
  else{
   box(water,x,y-.39,Z,1, .15,11.6);
   box(j%3?stone:chalk,x,y-.32,Z,.974,.64,3);
  }
  for(const s of [-1,1]){
   if(x>=130&&x<169)box(j%2?cedar:oak,x,y-.21,Z+s*4.5,.98,.42,2.75);
   box(j%4?slate:basalt,x,y+4.25,Z+s*w,1,12,.93);
   for(const h of [.25,3.56,8.5])box(h===3.56?patina:stone,x,y+h,Z+s*(w-.51),1,.33,.24);
   if(x<130||x>=169){
    bar(slate,[x-.38,y+.015,Z+s*4.21],[x+.33,y+.015,Z+s*3.41],.075);
    if(j%3===0)ball(0x9869a1,x,y+.042,Z+s*(.46+sin(j)),.19,.033,.095);
   }
  }
 }
 for(const x of [106,126,177])for(const s of [-1,1])
  box(basalt,x,galleryY(x)+4.45,Z+s*(x===177?4.79:7.3),.86,11,3.45);
 for(const x of [100,106,115,126,132,140,148,156,164,172]){
  const y=galleryY(x),w=x===115?8.24:5.13;
  arch(x,y+4.08,Z,w,.88);
  for(const s of [-1,1]){
   box(stone,x,y+2,Z+s*w,.9,4.28,.83);
   for(const h of [.31,3.97])box(patina,x,y+h,Z+s*w,1.17,.45,1.2);
   lamp(x,y+2.72,Z+s*(w-.62));
   if(x>=132&&x<169){
    post(iron,x,y+.96,Z+s*3.04,.13,2.23,.13);
    for(let k=0;k<3;k++)box(chalk,x,y+.38+k*.59,Z+s*3.04,.21,.1,.21);
   }
  }
  if(x>=132&&x<169)bar(brass,[x,y+8.2,Z],[x-.5,y+7.45,Z],.11);
 }
 for(const s of [-1,1]){
  box(oak,174,47.92,Z+s*4.34,5.7,5.3,.26);
  for(const h of [46,48,50])box(iron,174,h,Z+s*4.34,5.8,.22,.4);
  box(brass,173,47,Z+s*4.02,3,.14,.26);
 }
 // Half-frame secured in its rack, cable drum and wall-mounted gaff.
 for(const x of [111,118]){
  box(oak,x,40.3,Z-6.8,.42,5.6,.43);
  box(brass,x,42.9,Z-6.8,.53,.31,.56);
 }
 box(oak,114.5,42.73,Z-6.8,7.45,.32,.45);
 for(let j=0;j<=20;j++){
  const x=111.3+j*.32;
  for(const s of [-1,1])bar(j%3?cedar:oak,[x,42.6,Z-6.78],[x+s*.61,40+.68*sin(j*.29),Z-6.78],.044);
 }
 bar(cedar,[119,37.5,Z-7],[117,42.3,Z-6.2],.14);
 hoop(brass,117,42.26,Z-6.2,.32);
 for(const x of [110,113]){
  box(basalt,x,38.42,Z-4,1.2,1.92,2);
  wheel(x,39.32,Z-4,1.27,PI/2);
 }
 for(let i=0;i<19;i++)hoop(i%3?iron:cedar,110+i/6,39.27,Z-4,.68,PI/2);
 block(111.5,Z-4,4.6,2.6);block(114.5,Z-6.8,7.5,.65);
 for(let i=0;i<36;i++)part(ring,iron,109.5-i*.37,39.2-.78*sin(i/35*PI),Z-4,.24,.16,.2,0,0,i%2?PI/2:0);
 for(let i=0;i<11;i++){
  const x=113+i*.41;
  box(0x4f7163,x,37.7,Z+6,.42,.39,.91);
  bar(leaf,[x,37.9,Z+6],[x+.3,38.16,Z+5.8],.05);
  for(let j=0;j<5;j++)ball(j%2?0xa66998:0xb88cad,x+.3+.11*cos(j*1.26),38.2,Z+5.8+.11*sin(j*1.26),.19,.11,.17);
 }

 district('蓄水圓廳・雙閘',hallX,Z,175);
 const rotunda=zone.group,X=hallX;
 const radial=(a,r,y)=>[X+r*cos(a),y,Z+r*sin(a)];
 // Broken sunlight through a clerestory above the stone ribs.
 post(slate,X,62.8,Z,65,1.4,65);
 part(drum,0xe6e9dc,X,61.95,Z,12,.15,12,0,0,0,'lamp');
 for(let j=0;j<48;j++){
  const a=tau*j/48,angle=PI/2-a;
  const segment=(c,r,y,w,h,d)=>box(c,...radial(a,r,y),w,h,d,angle);
  if(j>=2&&j<=46)segment(j%2?basalt:slate,31,49,4.16,26,1.9);
  if(j<2||j>46){
   // Leave a clear throat for the descending corridor.
   segment(basalt,31,55,4.19,14,1.9);
  }
  segment(j%3?stone:basalt,26,36.46,3.93,2.08,8);
  segment(patina,22.35,37.46,3.08,.13,.31);
  for(const h of [48.4,54.1,60.8]){
   segment(h===54.1?brass:stone,29.7,h,4.04,.62,1.08);
   segment(patina,29.36,h-.52,4,.29,.65);
  }
  if(j%3===0){
   bar(stone,radial(a,29.5,54),radial(a,17,59.3),1.09,1.4);
   bar(chalk,radial(a,17,59.3),radial(a,5.89,61.33),.78,1.21);
   bar(brass,radial(a,0,61.76),radial(a,6,61.76),.1);
  }
  // A second, recessed row of slate courses catches light behind each bay.
  if(j>1&&j<47&&j%12>1&&j%12<11){
   for(let k=0;k<10;k++){
    const h=38.07+k*.98;
    segment((k*13+j)%5?0x3f5155:0x42575a,29.92,h,3.89,.949,.32);
   }
   if(j%3!==0){
    segment(iron,29.64,41.52,.17,7.67,.26);
    for(let k=0;k<4;k++)segment(brass,29.47,38.6+k*1.76,.32,.21,.16);
   }
  }
  if(j%3===0&&j%12!==0){
   const [u,,v]=radial(a,28.31,0);
   capital(u,37.5,v,1.47,5.14);
   capital(u,42.64,v,1.28,11.64);
   block(u,v,1.5,1.5);
   for(const h of [37.9,42.3,48.5,53.7]){
    post(brass,u,h,v,1.91,.21,1.91);
    post(patina,u,h+.37,v,2.08,.48,2.08);
   }
   lamp(...radial(a,27.39,41.4));
  }
  if(j%3===1){
   const mid=a+PI/48;
   for(let k=0;k<19;k++){
    const t=PI*(k+.5)/19;
    part(wedge,k===9?brass:stone,...radial(mid,28,42.6),5.4,5.4,3.18,PI/2-mid,t-PI/2);
    part(wedge,patina,...radial(mid,27.51,42.6),5.04,5.04,.61,PI/2-mid,t-PI/2);
   }
  }
  if(j%12>1&&j%12<11){
   post(stone,...radial(a,22.4,38.07),.34,1.15,.34);
   if(j%12<10)bar(brass,radial(a,22.4,38.55),radial(a+tau/48,22.4,38.55),.14);
  }
 }
 // Fluted piers carry the ends of the pool stairs. Brass waterline bands
 // align with the low stone bed, leaving headroom over both side routes.
 for(let j=0;j<4;j++)for(const s of [-1,1]){
  const a=j*PI/2;
  for(const r of [15.55,21.55]){
   const [x,y,z]=radial(a+s*Math.atan(3.03/r),hypot(r,3.03),hallY(r));
   post(basalt,x,y-.83,z,1.12,4.25,1.12);
   for(const h of [.26,1.08])post(brass,x,y+h,z,1.18,.11,1.18);
   post(stone,x,y+1.34,z,1.35,.19,1.35);
  }
 }
 post(water,X,34.59,Z,59,.52,59);
 post(stone,X,34.66,Z,10.45,.87,10.45);
 for(let j=0;j<4;j++){
  const a=j*PI/2;
  for(let i=0;i<15;i++){
   const r=22-(i+.5)*7/15;
   box(i%3?chalk:stone,...radial(a,r,hallY(r)-1.55),.476,3.1,5.1,-a);
  }
  for(let i=0;i<15;i++){
   const r=i+.5;
   box(j===2?cedar:i%3?basalt:stone,...radial(a,r,34.79),.984,.62,4.53,-a);
   if(j===2)for(const s of [-1,1])post(brass,X-r,35.13,Z+s*2,.13,.07,.13);
  }
 }
 // Paired sluices and signal plates, seen in profile from the upper landing.
 for(const s of [-1,1]){
  const z=Z+s*26.6;
  for(const u of [-1,1]){
   box(basalt,X+u*3.61,41.52,z,1.58,9.1,2.14);
   box(brass,X+u*3.61,45.94,z,1.78,.38,2.36);
   for(let i=0;i<9;i++)box(chalk,X+u*3.6,38.18+i*.48,z-s*1.1,.56,.088,.08);
  }
  for(let i=0;i<10;i++)box(i%2?oak:cedar,X,37.84+i*.62,z,5.9,.59,.64);
  box(patina,X,45.43,z,8,1.12,1.7);
  post(brass,X,43.3,z-s*.57,.33,7.15,.33);
  wheel(X,39.68,z-s*1.44,1.79,s<0?0:PI);
  block(X,z,8.8,4.73);
  for(let i=0;i<8;i++)hoop(iron,X+2.33,44.9-i*.55,z-s*.81,.37);
 }
 // A stranded garden, chipped enamel sign and russet net at the outlet.
 post(basalt,X,35.14,Z,5.48,1.42,5.48);
 post(cedar,X,35.86,Z,5.25,.21,5.25);
 for(let i=0;i<66;i++){
  const a=i*2.4,r=2.36*Math.sqrt(i/66),[x,,z]=radial(a,r,0),y=36.18+.49*sin(i)**2;
  post(leaf,x,(35.92+y)/2,z,.049,y-35.92,.049);
  ball(leaf,x,36,z,.68,.43,.56);
  for(let j=0;j<5;j++)ball([0xb66074,0xd29379,0x936795][i%3],x+.12*cos(j*1.26),y,z+.12*sin(j*1.26),.19,.13,.18);
  if(i%3===0)bar(oak,radial(a,2.66,34.85),radial(a+.31,2.54,35.97),.076);
 }
 bar(oak,[X,35.9,Z],[X+.48,37.58,Z],.14);
 box(patina,X+.47,37.49,Z,.12,.69,1.39,0,-.24);
 box(brass,X+.54,37.49,Z,.05,.17,1.03,0,-.24);
 arch(X-27,41,Z,5.22,1.45);
 for(let i=-6;i<=6;i++)bar(iron,[X-27,37.5,Z+i*.72],[X-27,41+Math.sqrt(25-(i*.72)**2),Z+i*.72],.13);
 block(X-27,Z,1.4,11);
 for(let i=0;i<19;i++)bar(cedar,[X-26.15,44.1,Z-4+i*.43],[X-26.15,38+.68*sin(i),Z-3+i*.34],.07);

 for(const {group,batches} of zones){
  for(const {shape,mat,rows} of batches.values()){
   const mesh=new T.InstancedMesh(shape,materials[mat],rows.length);
   rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
   mesh.castShadow=shape===cube&&mat!=='pane'&&mat!=='lamp';mesh.receiveShadow=true;
   mesh.userData.fine=[frond,ring,sphere,spoke].includes(shape);
   mesh.computeBoundingSphere();group.add(mesh);
  }
  batches.clear();
 }
 const skylight=new T.PointLight(0xb4ecff,0,53,2);
 skylight.position.set(X,52,Z);scene.add(skylight);
 // Soft haze below the oculus, restricted to the volume of the vault.
 const haze=new T.Mesh(new T.CylinderGeometry(5.7,10,26,48,1,true),new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 st;varying vec3 n,v;
  void main(){st=uv;vec4 p=modelViewMatrix*vec4(position,1.);
   n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec2 st;varying vec3 n,v;
  void main(){float e=max(0.,dot(normalize(n),normalize(v)));
   float beam=pow(e,2.)*smoothstep(.0,.54,st.y)*(.71+.16*sin(st.x*100.53)+.13*sin(st.x*50.265));
   gl_FragColor=vec4(.64,.82,.92,.105*beam);}`
 }));
 haze.position.set(X,48,Z);rotunda.add(haze);
 const lantern=new T.PointLight(0xffc17a,0,25,2);
 scene.add(lantern);
 return {
  update(p,walking,dusk,now=0,occluded=false){
   materials.clock.value=now*.001;
   const inside=walking&&p.x<185&&Math.abs(p.z-Z)<32&&p.y<55&&p.x>36;
   for(const {group,x,z,range} of zones){
    group.visible=group===gallery||group===rotunda?inside||!!p&&p.x<320&&p.x>165&&p.y<83&&Math.abs(p.z-Z)<38:
     group===portal&&occluded?false:
     !!p&&hypot(p.x-x,p.z-z)<range;
   }
   // At the mouth, most of the dome is behind the lintel. Suppress
   // sub-pixel hardware there, retaining its silhouette and solid piers.
   for(const m of rotunda.children)if(m.userData.fine)m.visible=!!p&&p.x<159;
   skylight.intensity=inside?(dusk?580:1230):0;
   lantern.intensity=inside?52:0;
   if(inside)lantern.position.set(p.x,p.y+1.5,p.z);
  },
  dispose(){materials.dispose();skylight.dispose();lantern.dispose()}
 };
}
