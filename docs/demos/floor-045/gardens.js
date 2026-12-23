// MIT · AI-assisted. Static architecture in metres; only the water follows time.
import * as T from '../floor-041/three.module.min.js';
import {canopy,weather} from './craft.js';
import {waterLevelAt,waterColors,block,ground,villageFloor,wet,lots,hits,seedRoads as roads,levels,spillways,drops,roadBed,freeboard} from './map.mjs';

const {PI,sin,cos}=Math;
const chalk=0xe8d5ae,stone=0xcdae88,ochre=0xb7885c,wood=0x80502f,iron=0x253f48,
 brass=0xd89542,teal=0x196769,roof=0x287e77,water=waterColors.branch,leaf=0x407756,
 jade=0x77a746,petals=[0xe35b6a,0xe793ac,0xeba93f,0xbd78cb,0xebe2bb];

export function buildGardens(scene){
 let seed=441;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rock=weather(new T.MeshStandardMaterial({roughness:.88}));
 const crown=canopy(9),leaves=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91});
 const glass=new T.MeshStandardMaterial({roughness:.17,metalness:.18,transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide});
 const clock={value:0};
 const falls=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false});
 // Each strand has its own phase. Retain Three's fog, colour conversion and exposure.
 falls.onBeforeCompile=shader=>{
  shader.uniforms.flowTime=clock;
  shader.vertexShader='varying vec2 flowUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nflowUV=uv; transformed.z+=0.12*sin(uv.y*3.14159);');
  shader.fragmentShader='varying vec2 flowUV; uniform float flowTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float x=flowUV.x, y=flowUV.y;
   float f=sin(22.*x+sin(x*71.)+y*3.)*.5+.5;
   float gleam=smoothstep(.45,1.,sin(y*18.+flowTime*6.+floor(x*23.)*9.));
   float foam=pow(1.-y,5.)+.6*pow(y,10.);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.99,1.),clamp(.09+f*.27+gleam*.34+foam,0.,1.));
   diffuseColor.a=.63+.29*f;
  `);
 };
 const mist=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
 mist.onBeforeCompile=shader=>{
  shader.uniforms.flowTime=clock;
  shader.vertexShader='varying vec2 plume;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nplume=uv;');
  shader.fragmentShader='varying vec2 plume; uniform float flowTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 p=plume*2.-1.;
    p.y+=.09*sin(11.*p.x+flowTime)+.05*sin(27.*p.x-flowTime);
    diffuseColor.a=.47*pow(max(0.,1.-dot(p,p)),2.);
  `);
 };
 // Diffraction colours are a faint, fixed view through spray, with no scripted event.
 const prism=new T.MeshBasicMaterial({transparent:true,opacity:.12,side:T.DoubleSide,depthWrite:false});
 const bow=new T.RingGeometry(.987,1,64,1,.12,PI-.24);
 const cube=new T.BoxGeometry(),orb=new T.IcosahedronGeometry(.5,0),
  barrel=new T.CylinderGeometry(.5,.46,1,12),spire=new T.ConeGeometry(.5,1,8),
  arc=new T.TorusGeometry(1,.08,5,18,PI),circle=new T.TorusGeometry(1,.115,6,24),
  sheet=new T.PlaneGeometry(1,1,1,8);
 const stamp=new T.Object3D(),groups=new Map();
 const group=(x,y,z)=>{
  const g=new T.Group();g.position.set(x,y,z);scene.add(g);groups.set(g,new Map());return g;
 };
 const garden=group(-1000,villageFloor,-900),near=group(-1000,villageFloor,-900);
 const city=group(550,215.52,-1250),shops=group(550,215.52,-1250);
 let layer=garden;
 function piece(geo,c,x,y,z,w,h,d,yaw=0,roll=0,pitch=0,mat=rock){
  const batches=groups.get(layer),key=geo.id+'-'+mat.id;
  if(!batches.has(key))batches.set(key,{geo,mat,rows:[]});
  stamp.position.set(x,y,z);stamp.rotation.set(pitch,yaw,roll,'YXZ');stamp.scale.set(w,h,d);
  stamp.updateMatrix();batches.get(key).rows.push([stamp.matrix.clone(),new T.Color(c)]);
 }
 const box=(...a)=>piece(cube,...a),ball=(...a)=>piece(orb,...a),post=(...a)=>piece(barrel,...a);
 const pane=(c,x,y,z,w,h,d,yaw=0,roll=0,pitch=0)=>piece(cube,c,x,y,z,w,h,d,yaw,roll,pitch,glass);
 const solid=(x,z,w,d)=>block(layer.position.x+x,layer.position.z+z,w,d);
 function tree(x,y,z,r){
  post(wood,x,y+r,z,.3*r,r*2,.3*r);
  piece(crown,0xd5ddc0,x,y,z,r*.69,r*.81,r*.69,x,0,0,leaves);
 }
 function cluster(x,y,z,size,color){
  ball(leaf,x,y,z,size,size*.65,size);
  for(let j=0;j<4;j++){
   const h=y+(.2+rand()*.22)*size,a=x+cos(j*2)*size*.31,b=z+sin(j*2)*size*.3;
   for(let k=0;k<5;k++)ball(color,a+cos(k*1.26)*size*.103,h,b+sin(k*1.26)*size*.103,size*.167,size*.112,size*.185,k*1.26);
   ball(0xc88e47,a,h+.046*size,b,size*.105,size*.107,size*.105);
  }
 }
 function lantern(x,y,z){
  for(const h of [0,.76])box(iron,x,y+h,z,.59,.12,.59,PI/4);
  post(0xebb857,x,y+.36,z,.48,.68,.48);
  piece(spire,teal,x,y+1,z,.92,.44,.92);
 }
 function wheel(x,y,z,r){
  for(const a of [-.32,.32])piece(circle,wood,x,y,z+a,r,r,r);
  for(let k=0;k<16;k++){
   const a=k*PI/8;
   box(ochre,x+r*cos(a),y+r*sin(a),z,r*.24,.21,1.12,0,a);
   if(k<8)box(wood,x,y,z,2*r,.14,.2,0,a);
  }
  post(brass,x,y,z,.46,1.8,.46,0,0,PI/2);
 }
 // Tiers are offset in depth. The lower central outlets are empty.
 box(0x837467,0,14,-38,156,32,31);solid(0,-38,156,31);
 for(let row=0;row<3;row++){
  const y=row*9.7,z=-10-row*6.5;
  box(stone,0,y+4.2,z-4,156,11,8);solid(0,z-4,156,8);
  for(const [h,c,depth] of [[.5,iron,1],[8.1,ochre,1.5],[8.76,chalk,2.25],[9.2,teal,2],[9.65,stone,2.3]])
   box(c,0,y+h,z,156,.44,depth);
  for(let i=-6;i<=6;i++){
   const x=i*12,dry=row===0&&Math.abs(i)<=1;
   box(dry?0xb99570:0x426367,x,y+3.83,z+.05,10.4,7.65,.3);
   piece(arc,chalk,x,y+3.5,z+.32,5.12,4.25,5);
   for(const s of [-1,1]){
    box(chalk,x+s*5.2,y+3.75,z+.37,.64,7.5,.82);
    box(brass,x+s*5.2,y+3.5,z+.52,1,.35,1.15);
   }
   if(!dry){
    piece(sheet,0xc6e3e8,x,y+1.88,z+3.2,16,7,.1,0,0,0,mist);
    piece(sheet,0xe1e7de,x+.8,y+1.57,z+3.8,13,5,.1,.16,0,0,mist);
   }
   if(dry)for(let k=0;k<10;k++){
    for(let j=0;j<4;j++)box([stone,0xd3b186,0xb79069][(k+j)%3],x+(j-1.5)*2.4,y+.46+.72*k,z+.22,2.35,.69,.12);
   }
   for(let j=-2;j<=2;j++){
    const a=x+j*1.92;
    box(dry?0x987256:water,a,y+8.98,z+1.12,1.64,.23,.72);
    if(!dry){
     const len=8.86;
     piece(sheet,0x4bbfcd,a,y+4.46,z+1.54,1.15+rand()*.72,len,1,0,0,0,falls);
     ball(0xb9e6df,a,y+.38,z+1.64,2.6,.7+rand(),1.56);
     for(let k=0;k<3;k++)ball(0xd0e7df,a+rand()*1.5-.75,y+.7+rand(),z+2.2,.25,.23,.22);
    }else for(let k=0;k<4;k++)box(0xebe1c5,a+rand()-.5,y+8.45,z+.82,.18+rand()*.23,.4+rand(),.09);
    cluster(a,y+9.92,z-.05,1.7,petals[(row+i+6)%5]);
    for(let k=0;k<3;k++)ball(leaf,a+rand()-.5,y+9.56,z+1.23,.45,.5+rand(),.32);
   }
   if(row===2)tree(x+4,y+10,z-2,1.4+rand());
   else cluster(x,y+.78,z+3.4,2,petals[(i+8)%5]);
  }
 }
 for(const [i,c] of [0xe88688,0xebb765,0xebe1a5,0x69d196,0x51bdde,0x9773bb].entries()){
  const r=27-i*.315;
  piece(bow,c,1,3,-6,r,r*.69,1,0,0,0,prism);
 }
 // Gravity feed, upper aqueduct and a bronze bell tower against the ridgeline.
 for(let i=-7;i<=7;i++){
  const x=i*10;
  box(chalk,x,35,-41,1.6,11,2);
  if(i<7)piece(arc,stone,x+5,35,-41,5,4.8,9);
  tree(x-3,30,-33,1+rand());
 }
 for(const [y,c] of [[40,iron],[40.6,stone],[41.3,teal]])box(c,0,y,-41,144,.63,3);
 for(const s of [-1,1]){
  const x=s*48;
  box(chalk,x,38,-29,8,18,8);
  for(let k=0;k<3;k++)box(teal,x,34+k*6,-29,9,.6,9);
  for(const a of [-3,3])for(const b of [-3,3])box(iron,x+a,50,-29+b,.68,7,.68);
  post(brass,x,50,-29,3,3.6,3);post(ochre,x,48.25,-29,4.4,.48,4.4);
  piece(spire,roof,x,57,-29,15,9,15,PI/8);post(brass,x,62,-29,.34,3,.34);
  wheel(s*56,4.2,-6.95,3.6);
 }
 // Promenade and uphill glass arcade.
 box(stone,0,-1,4,126,2.04,28);
 box(0x967c63,0,4,34,100,20,16);
 box(chalk,0,13.6,34,100,.85,16.5);
 for(const s of [-1,1]){
  box(teal,0,14.04,34+s*5.8,99,.04,.3);
  box(brass,0,14.05,34+s*5.35,99,.05,.08);
 }
 const low=ground(-810,-866)+.52-villageFloor;
 const slope=Math.atan((14-low)/140),length=140/Math.cos(slope);
 for(const [z,h,w,c] of [[34,-.53,8,stone],[30.2,.46,.43,iron],[37.8,.46,.43,iron],[30.2,1,.58,brass],[37.8,1,.58,brass]])
  box(c,120,(14+low)/2+h,z,length,h<0?1.1:.18,w,0,-slope);
 for(let i=0;i<14;i++){
  const x=55+10*i,y=14-(x-50)*(14-low)/140;
  box(stone,x,(y-4)/2,34,2,y+4,7.6);
 }
 for(const z of [30.2,37.8])solid(120,z,139,.48);
 for(let i=-6;i<=6;i++){
  const x=i*8;
  for(const z of [28.4,39.6]){
   if(!i&&z<30){piece(arc,brass,4,19,z,4,2,3);continue}
   post(chalk,x,17.5,z,.58,7,.58);solid(x,z,.66,.66);
   for(const k of [14.4,20.7])post(teal,x,k,z,.94,.69,.94);
   if(i<6)piece(arc,brass,x+4,19,z,4,2,3);
   if(i%2===0&&i!==0)cluster(x,15,z===28.4?29.4:38.6,1.4,0xe17094);
  }
  piece(arc,iron,x,20.6,34,5.65,3,2,PI/2);
  if(i===6)continue;
  for(let j=0;j<8;j++){
   const a=(j+.5)*PI/8;
   pane([0x50bfca,0x67ced9,0xe9ba60,0x8cb9c5][j%4],x+4,20.6+3*sin(a),34+5.65*cos(a),7.95,.09,PI/8*Math.hypot(3*cos(a),5.65*sin(a)),0,0,Math.atan2(3*cos(a),5.65*sin(a)));
  }
 }
 for(const z of [26.4,41.6])for(let i=-12;i<12;i++){
  const x=i*4+2;
  if(z<30&&Math.abs(Math.abs(x)-36)<4)continue;
  for(const [y,w,c] of [[14.12,.24,stone],[14.54,.07,teal],[15,.13,brass]])box(c,x,y,z,4,w,.21);
  for(let j=0;j<4;j++)box(iron,x+j-1.5,14.52,z,.07,1,.07);
  solid(x,z,4,.21);
 }
 for(const s of [-1,1]){
  for(let i=0;i<80;i++){
   const h=(i+1)*.175,z=3+(i+.5)*23/80;
   box(i%5?chalk:stone,s*36,h/2-1,z,6,h+2,.288);
   for(const k of [-1,1])box(teal,s*36+k*3.2,h/2-.6,z,.43,h+3,.29);
  }
  for(const k of [-1,1]){
   box(brass,s*36+k*3.2,7.95,14.5,.46,.13,27,0,0,-Math.atan(14/23));
   solid(s*36+k*3.2,14.5,.45,23);
  }
 }
 // Recesses under the raised gallery, edged with hanging greenery.
 for(let j=-3;j<=3;j++){
  const x=j*9;
  box(teal,x,4,25.91,7.8,10,.25);
  piece(arc,chalk,x,7,25.55,4.05,4.15,5);
  for(const sign of [-1,1])box(chalk,x+sign*4,3.5,25.56,.54,7,.56);
  for(let i=0;i<8;i++)ball(i%2?leaf:jade,x-3.5+i,12.2,25.32,1.4,1+(i*5+j+6)%4,.9);
 }
 // A row of inhabited facades opposite the catch basins. Keep both stair mouths clear.
 for(const x of [-55,-45,-25,-14,14,25,45,55]){
  const h=5.5+rand()*3;
  box(rand()>.5?chalk:0xe4bb87,x,h/2,14,9.9,h,8);solid(x,14,9.9,8);
  for(const s of [-1,1])box(s<0?roof:teal,x+s*2.7,h+1,14,5.9,.28,10,0,-s*.36);
  for(const y of [0.4,3.6,h])box(wood,x,y,9.9,10,.28,.24);
  for(const dx of [-4.8,0,4.8])box(wood,x+dx,h/2,9.86,.23,h,.25);
  for(const dx of [-2.4,2.4]){
   box(iron,x+dx,1.28,9.8,1.75,2.56,.29);
   box(teal,x+dx,4.62,9.8,2.3,1.6,.32);
   for(const j of [-1,0,1])box(brass,x+dx+j*.86,4.62,9.6,.08,1.6,.12);
   box(wood,x+dx,3.93,9.4,2.7,.35,.76);
   cluster(x+dx,4.2,9.13,.9,petals[Math.floor(rand()*5)]);
  }
  for(let i=0;i<10;i++)box(i%2?chalk:0xb64a3a,x-4.5+i,3.1,8.7,.99,.12,2.55,0,0,-.32);
  lantern(x,2,9.3);
 }
 for(let i=-6;i<=6;i++){
  const x=i*12,dry=Math.abs(i)<=1;
  // Matching dimensions on the wet and dry branch channels.
  for(const z of [-9,-6])box(dry?chalk:0x749390,x,.4,z,12,.8,.43);
  box(dry?0xcc9f64:water,x,dry?.11:.66,-7.5,12,.12,2.62);
  solid(x,-7.5,12,3.5);
  if(!dry)box(0x5e908c,x,.045,-3.6,12,.045,3.8);
  if(i%2===0){
   box(stone,x,.36,-4.85,7,.72,1.45);solid(x,-4.85,7,1.45);
   box(wood,x,.74,-4.85,6.72,.07,1.19);
   for(let j=-7;j<=7;j++){
    const a=x+j*.41,h=dry?.35+rand()*.37:.82+rand()*.34;
    post(dry?0x848044:leaf,a,.75+h/2,-4.85,.048,h,.048);
    for(const s of [-1,1])ball(dry?0x9b904d:jade,a+s*.12,.75+h*.61,-4.85,.33,.13,.14,0,dry?-s*.68:s*.53);
    if(dry)box(0x807238,a+.08,.72+h,-4.85,.24,.038,.045,0,-.65);
    ball(dry?0xaa7041:petals[(i+8)%5],a+(dry?.17:0),.75+h-(dry?.13:0),-4.85,.27,.2,.24);
   }
  }
 }
 for(const s of [-1,1]){
  // Wall ends before the through street. Raised sluice boards expose open sills.
  box(stone,18*s,1.2,-7.15,.9,2.4,5.8);solid(18*s,-7.15,.9,5.8);
  box(iron,18*s,2.45,-7.15,1.17,.18,6);
  for(const z of [-8.8,-6.25])box(wood,s*6,1.76,z,.32,3.5,.32);
  solid(s*6,-6.25,.32,.32);
  for(let i=0;i<5;i++)box(i%2?wood:ochre,s*6,1.58+i*.27,-7.53,.23,.265,2.4);
  for(const y of [1.65,2.46,3.26])box(iron,s*6,y,-7.53,.36,.13,2.95);
  post(brass,s*6,2.86,-7.53,.12,1.8,.12);
  piece(circle,brass,s*6,3.72,-7.53,.42,.42,.4,0,0,PI/2);
 }
 layer=near;
 // Sand-scoured flagstones, limescale streaks and the spilled trail.
 for(let j=-3;j<6;j++)for(let i=-24;i<=24;i++){
  const x=i*1.8+(j%2)*.9,z=j*1.23;
  box((Math.abs(x)<18||z>-.5)?[0xd5b78e,0xd9ba95,0xd9b184][(j+i+28)%3]:0x779d98,x,.043,z,1.781,.062,1.207);
 }
 for(let i=0;i<430;i++){
  const x=rand()*34-17;
  ball(ochre,x,.086,-4.12+rand()*.87,.06+rand()*.09,.033,.083);
  if(i<160)ball(0xe9dcc4,x,.84,-5.91,.31,.1,.34);
  if(i<75)ball(0x936d50,-4+i*.38,.084,.45*sin(i*.23)+rand()*.32,.07+rand()*.27,.01,.16);
 }
 function bucket(x,z,i){
  post(wood,x,.37,z,.69,.71,.69);
  for(let j=0;j<14;j++){
   const a=PI*j/7;
   box((j+i)%3?0x995b32:0xbd834a,x+.336*sin(a),.47,z+.336*cos(a),.14,.78,.052,a);
  }
  for(const y of [.24,.66])post(iron,x,y,z,.78,.066,.78);
  post(i%2?water:0x633c23,x,.732,z,.62,.02,.62);
  piece(arc,iron,x,.72,z,.36,.48,.36);
  for(let k=0;k<=i%3;k++)box(chalk,x+k*.08-.08,.46,z+.37,.035,.17,.032,0,.23);
  if(i%2)box(ochre,x-.22,.55,z+.33,.14,.53,.06,-.56);
  solid(x,z,.76,.76);
 }
 for(const [i,x] of [-8,-7.1,-3,2.6,3.5,4.4,10].entries())bucket(x,-3.12+rand()*.55,i);
 box(wood,3.5,1,-2.81,.95,.05,.064,.19);
 ball(ochre,3.1,.96,-2.73,.33,.13,.3);
 for(const x of [-42,-26,-12,12,26,42]){
  post(iron,x,1.83,5,.19,3.62,.19);lantern(x,3.6,5);solid(x,5,.36,.36);
  tree(x+1.6,.05,6.6,1.1);solid(x+1.6,6.6,.55,.55);
 }
 // The clifftop intake meets the head race, header trough and stepped outfalls.
 box(stone,0,29.6,-39,16,1,32);
 box(water,0,30.19,-39,13.9,.15,32);
 for(const x of [-7.4,7.4])box(teal,x,30.35,-39,.83,.86,32);
 box(water,0,30.18,-24,153,.18,3.8);
 for(let x=-72;x<=72;x+=12){
  box(water,x,29.52,-22,10.2,1.53,.24);
  box(stone,x+5.65,30.32,-24,1.04,.72,4.4);
 }
 for(const s of [-1,1]){
  box(water,s*71, .21,-7.8,13,.14,2.5);
  box(stone,s*72,-.47,-7.8,16,1.15,3.8);
 }
 layer=group(0,0,0);
 // Pairs of bridge piers frame the carriageway, leaving the full path clear.
 for(const [x,z,len,width] of [[21,-1250,49,12],[26,-1350,50,8],[400,-1250,32,12],[700,-1150,40,12],
   [-1000,-1000,24,8],[-560,-1080,27,8],[800,-1150,28,12],[402,-650,42,8]]){
  const y=roadBed(x,z);
  for(const s of [-1,1]){
   const b=z+s*(width/2-.35);
   for(let k=0;k<=6;k++){
    const a=x+len*(k/6-.5),h=y;
    box(stone,a,h+.43,b,.88,1.45,.88);
    box(teal,a,h+1.21,b,1,.25,1);
    if(k===0||k===6)lantern(a,h+1.34,b);
    if(k<6){
     for(const dy of [.32,1])box(dy===1?brass:iron,a+len/12,h+dy,b,len/6,.18,.25);
    }
   }
  }
  if(x===-1000||x===21||x===700){
   for(const s of [-1,1]){
    box(iron,x+s*(len/2-1),y+3,z-width/2,1.2,8,1.2);
    box(iron,x+s*(len/2-1),y+3,z+width/2,1.2,8,1.2);
    piece(arc,teal,x+s*(len/2-1),y+6.7,z,width/2,4,6,PI/2);
   }
   for(let k=-3;k<=3;k++)pane(0x57c7c4,x,y+10.5-.34*k*k,z+width*k/7,len,.18,width/6,0,0,Math.atan(.68*k/(width/7)));
  }
 }
 const stalls=group(0,0,0);layer=stalls;
 // Open-sided stalls under striped cloth, facing the bridge and its canal street.
 for(const [z,start,stop] of [[-1250,-349,-46],[-1080,-474,-130]]){
  for(let x=start;x<=stop;x+=23)for(const s of [-1,1]){
   if(Math.abs(x+230)<11||Math.abs(x+100)<11||Math.abs(x+360)<11)continue;
   const b=z+s*(z===-1250?10.3:8.2);
   if(wet(x,b,5)||lots.some(o=>Math.abs(x-o.x)<o.w/2+3.6&&Math.abs(b-o.z)<o.d/2+2.6))continue;
   const y=ground(x,b),fabric=[0xac4d41,0x147274,0xd78f3d,0x705884][Math.abs(x)%4];
   box(wood,x,y+.56,b,5.6,1.36,2.55);solid(x,b,5.6,2.55);
   for(const t of [-1,1]){
    post(iron,x+t*2.64,y+1.5,b,.18,3.9,.18);
    lantern(x+t*2.62,y+2.27,b-s*1.4);
   }
   for(let k=-3;k<=3;k++){
    box(k%2?chalk:fabric,x+k*.94,y+3.47,b,.95,.19,4.6,0,0,-s*.17);
    box(k%2?chalk:fabric,x+k*.94,y+2.87,b-s*2.24,.95,.5,.11);
    for(let j=-1;j<=1;j++)ball([0xf8b339,0xcf6854,0x88a744][j+1],x+k*.73,y+1.39,b+j*.59,.64,.58,.58);
   }
  }
 }
 // The lower garden is fed by the village collector. The whole weir fits
 // inside a non-walkable water strip, including its stone cheeks.
 const lower=group(0,0,0);
 layer=lower;
 for(const [row,z] of drops.entries()){
  const top=levels[row],base=levels[row+1],h=top-base;
  for(const [col,x] of spillways.entries()){
   // survey owns the level pool and opaque weir. Add only the veil and spray.
   for(const s of [-1,1]){
    box(stone,x+s*4.65,base+h/2,z+10,.65,h+1.25,20.65);
    box(teal,x+s*4.65,top+.66,z+10,.78,.19,21);
    post(chalk,x+s*4.65,base+h*.5,z+20.23,.85,h+1.8,.85);
    post(brass,x+s*4.65,top+.98,z+20.23,1,.24,1);
   }
   for(let k=-3;k<=3;k++){
    const a=x+k*1.22;
    piece(sheet,0x56cbd3,a,base-freeboard+h/2,z+20.12,1.18,h+.18,1,0,0,0,falls);
    ball(0xd1f8eb,a,base-freeboard+.06,z+20.83,1.46,.47,1.76);
   }
   piece(sheet,0xd2f6ec,x,base-freeboard+1,z+21.4,12,2.4,1,0,0,0,mist);
   // Bridge openings stay clear of masonry; coping stones follow each reach.
   for(const s of [-1,1]){
    const a=x+s*5.38;
    for(const [offset,len] of [[28.5,14],[51.5,16]]){
     if(hits(a,z+offset,roads,len/2-.1))continue;
     box(stone,a,base+.11,z+offset,.88,.78,len);
     box(chalk,a,base+.55,z+offset,.97,.14,len);
     box(teal,a,base+.36,z+offset,.93,.08,len);
    }
    for(const b of [z+22,z+35,z+45]){
     if(hits(a,b,roads,2))continue;
     post(iron,a,base+.69,b,.39,1.36,.39);
     lantern(a,base+1.33,b);
    }
    const tx=x+s*16.75;
    if(Math.abs(tx+240)>4){
     tree(tx,ground(tx,z+29),z+29,1.47);
     tree(tx,ground(tx,z+49),z+49,1.12);
    }
    const bx=x+s*10.6;
    if(Math.abs(bx+240)>6){
     for(const b of [z+46,z+53]){
      if(hits(bx,b,roads,4.5))continue;
      const y=ground(bx,b);
      box(stone,bx,y+.18,b,8.5,.58,2.3);
      box(leaf,bx,y+.61,b,8.25,.48,2);
      solid(bx,b,8.5,2.3);
      for(let j=-4;j<=4;j++)ball(petals[(col+row+2)%5],bx+j*.85,y+.94,b,.77,.55,1.3);
     }
    }
   }
   // Alternating pairs of beds leave the side lanes and central stair open.
   for(const s of [-1,1]){
    const a=x+s*10.7;
    for(const b of [z+23.7,z+32.4]){
     if(Math.abs(a+240)<6||Math.abs(a+380)<6)continue;
     const y=ground(a,b);
     box(ochre,a,y+.24,b,9,.62,2.8);
     box(chalk,a,y+.58,b,9.3,.19,3);
     box(leaf,a,y+.83,b,8.86,.46,2.56);
     solid(a,b,9.3,3);
     for(let j=-4;j<=4;j++){
      for(const k of [-1,1])ball(petals[(col+row+(s>0?1:0))%5],a+j*.95+k*.14,y+1.07+.06*(j%2),b+k*.46,.71,.58,.75);
     }
    }
   }
   if(col===7)continue;
   // The shaded loggia steps back from each outlet.
   const a=x+25;
   if(a===-380)continue;
   for(let j=-2;j<=2;j++){
    const cx=a+j*4.5;
    post(chalk,cx,base+1.74,z+21.5,.48,3.68,.48);
    post(teal,cx,base+3.6,z+21.5,.72,.29,.72);
    solid(cx,z+21.5,.5,.5);
    if(j<2)piece(arc,stone,cx+2.25,base+2.64,z+21.5,2.25,1.49,3.6);
   }
   box(roof,a,base+4.32,z+21.5,19.6,.32,3.6);
   box(brass,a,base+4.13,z+23.25,19.6,.12,.16);
  }
  // The shared path profile owns landings, side walls and treads.
 }
 const nursery=group(0,0,0);layer=nursery;
 // A continuous nursery along the old village road visually ties the cliff to the header.
 for(let a=-906;a< -600;a+=12){
  for(const z of [-834,-804]){
   if(wet(a,z,4)||hits(a,z,roads,5))continue;
   const y=ground(a,z);
   box(stone,a,y+.16,z,8,.66,2.4);
   box(leaf,a,y+.56,z,7.8,.53,2.24);
   solid(a,z,8,2.4);
   for(let i=-4;i<=4;i++)ball(petals[Math.abs(a/6+i)%5],a+.8*i,y+.91,z,.72,.6,1.1);
   tree(a+4.6,ground(a+4.6,z),z,1.32);
  }
 }
 // Working boats moored along the west quay, dye vats and mill races.
 for(const [x,z] of [[-5,-1280],[-3,-1310],[-165,-1200],[395,-1120],[697,-1090]]){
  const y=ground(x,z)+.27;
  box(wood,x,y+.32,z,3.8,.76,12);
  for(const s of [-1,1]){
   box(ochre,x+s*1.85,y+.9,z,.25,.88,12);
   box(wood,x,y+.81,z+s*6,3.7,1,.38);
  }
  for(let i=-2;i<=2;i++)box(i%2?stone:ochre,x,y+1.4,z+2*i,2.8,1.55,1.83);
 }
 for(const [x,z] of [[738,-1193],[775,-1193],[725,-1193],[-313,-1190],[-343,-1185]]){
  const y=ground(x,z);
  wheel(x,y+3.4,z,3.8);
  for(const a of [-4.1,4.1])box(iron,x+a,y+1.88,z,1,5.2,1);
  box(wood,x,y+4,z-1,9,.7,.8);
  solid(x,z,9.1,2.5);
 }
 for(const s of [-1,1])for(let i=0;i<5;i++){
  const x=-560+s*6,z=-1040+i*8,y=Math.max(ground(x,z),waterLevelAt(-560,z-2)+.45);
  const base=Math.min(ground(x,z+2),waterLevelAt(-560,z+2))-.6;
  post(0x82735e,x,(base+y)/2,z,4.22,y-base,4.22);
  post(wood,x,y+.75,z,4,1.65,4);
  post([0x804877,0x3f6978,0xbb7553][i%3],x,y+1.6,z,3.6,.22,3.6);
 }
 // Mark the long west road with repeating brass lamps and trimmed windbreaks.
 const westRoad=group(0,0,0);layer=westRoad;
 for(const [x,z,u,v] of [[360,-1250,-500,-1250],[-500,-1250,-740,-900]]){
  const length=Math.hypot(u-x,v-z),nx=(v-z)/length,nz=(x-u)/length;
  for(let step=24;step<length-10;step+=35){
   for(const side of [-1,1]){
    const a=x+(u-x)*step/length+side*nx*8.3,b=z+(v-z)*step/length+side*nz*8.3;
    if(a< -35&&a> -370||wet(a,b,1)||a>100&&Math.abs(a-50-Math.round((a-50)/100)*100)<10)continue;
    const y=ground(a,b);
    post(stone,a,y+.48,b,1.1,1.4,1.1);
    post(teal,a,y+2,b,.28,4,.28);
    lantern(a,y+4,b);
    if(a<0&&!lots.some(o=>Math.hypot(o.x-a,o.z-b)<19))tree(a+side*nx*5,ground(a+side*nx*5,b+side*nz*5)-.4,b+side*nz*5,1.85);
   }
  }
 }
 // Link the market to the westbound arterial with a covered glass walk.
 layer=city;
 for(const [cx,cz,len,h] of [[0,-36,108,11],[0,-112,86,10],[-100,0,96,6]]){
  const walk=cx!==0;
  for(const s of [-1,1]){
   const z=cz+s*3;
   box(teal,cx,h,z,len,.52,.4);
   box(brass,cx,h+.43,z,len,.12,.35);
   if(!walk)pane(0x3cbaba,cx,h+1.06,z,len,1.9,.14);
   box(iron,cx,h+2,z,len,.15,.23);
   for(let i=-3;i<=3;i++){
    const x=cx+i*len/6;
    box(iron,x,h+1,z,.18,2,.17);
    if(i!==0){
     post(chalk,x,(h-1)/2,z,1.25,h+1,1.25);
     post(teal,x,h-1,z,1.86,1.08,1.86);
     solid(x,z,1.22,1.22);
    }
   }
   for(const j of [-3,-2,0,2]){
    const half=len/12*(j===0?2:1);
    piece(arc,brass,cx+(j===0?0:(j+.5)*len/6),h-3.3,z,half,3.16,3.8);
   }
  }
  for(let i=0;i<24;i++){
   const x=cx+len*((i+.5)/24-.5);
   pane([0x47c4cc,0x59a8cf,0xebb742,0x4aadb4][i%4],x,h+.23,cz,len/24,.28,6);
   box(iron,x-len/48,h,cz,.14,.28,6);
  }
 }
 // The high feeders cross above the aisle under the glass dome.
 for(const s of [-1,1]){
  const x=s*7;
  for(const sign of [-1,1]){
   box(iron,x+sign*1.65,9,-148,.18,.34,54);
   pane(0x36b2b0,x+sign*1.65,9.69,-148,.12,1.1,54);
   box(brass,x+sign*1.65,10.23,-148,.16,.11,54);
  }
  for(let i=-4;i<=4;i++){
   box(brass,x,9,-148+i*6,3.48,.28,.2);
   pane(i%2?water:0x658dcb,x,9.1,-148+i*6,3.3,.17,5.95);
  }
  for(const z of [-172,-160,-148,-136,-124]){
   box(iron,0,8.7,z,18,.28,.3);
   post(teal,x+s*2,4.3,z,.38,8.7,.38);
   solid(x+s*2,z,.38,.38);
   piece(arc,brass,0,6.14,z,9,2.48,3);
   box(brass,x,7.56,z,.07,2,.07);
   lantern(x,5.85,z);
  }
  // Glass chimes below the arch and coloured light on the paving.
  for(let i=0;i<6;i++){
   const x=s*(4.2+i*.81),h=10.45-i*.61;
   box(brass,x,(h+13)/2,-17.85,.035,13-h,.035);
   piece(spire,[teal,brass,0xb24136][i%3],x,h,-17.85,.58,.82,.58);
   box(brass,x,h-.54,-17.85,.045,.67,.045);
   box(i%2?teal:0xd1684a,x,h-1.21,-17.85,.18,.76,.04,0,s*.12);
  }
  for(let j=0;j<2;j++)for(let i=0;i<5;i++)
   pane([0x149cbb,0xebbd44,0xd25751,0x468fa1][(i+j)%4],s*(1.1+i*1.68),.046,-9-j*2.17-i*.43,1.56,.006,2, s*.24);
 }
 // A moored flat-bottomed skiff and cargo in the transparent channel.
 for(const s of [-1,1]){
  box(wood,2,12.3,-36+s*1.11,9,1.2,.19,0,0,-s*.24);
  box(brass,2,12.93,-36+s*1.25,9,.13,.21);
  box(wood,2+s*4.63,12.4,-36,.23,1.42,2.4,0,-s*.45);
 }
 box(wood,2,11.73,-36,9,.25,2);
 for(const x of [-.7,1.5,3]){
  box(ochre,x,12.64,-36,1.41,1.5,1.65);
  for(const z of [-36.85,-35.15])box(wood,x,12.7,z,1.8,.13,.08,0,.76);
 }
 layer=shops;
 for(const s of [-1,1]){
  for(const z of [-46,-73]){
   wheel(s*23,1.6,z,1.4);
   box(wood,s*23,.58,z,2,1.16,1.25);solid(s*23,z,2.2,1.5);
   for(const y of [1.2,2.2,3.2]){
    box(wood,s*24,y,z+3,1.22,.11,3.1);
    for(let i=0;i<6;i++){
     const a=z+1.8+i*.46,c=[0x38aba4,0x639ec1,0xce763e][i%3];
     ball(c,s*23.76,y+.31,a,.43,.54,.43);
     post(c,s*23.76,y+.6,a,.16,.32,.16);
     post(brass,s*23.76,y+.79,a,.2,.055,.2);
    }
   }
   solid(s*24,z+3,1.2,3.1);
  }
  for(const [i,z] of [-127,-138,-149,-160,-170].entries()){
   for(let k=-2;k<=2;k++){
    const a=z+1.04*k;
    box(ochre,s*11.88,1.32,a,1.6,.28,.98);
    if(i%2){
     post(teal,s*11.88,1.78,a,.6,.73,.6);
     cluster(s*11.88,2.43,a,.96,petals[k+2]);
    }else for(let j=0;j<9;j++)
     ball(petals[k+2],s*(11.43+j%3*.44),1.61+rand()*.15,a+Math.floor(j/3)*.28-.29,.43,.43,.38);
   }
  }
 }
 for(const [g,batches] of groups)for(const {geo,mat,rows} of batches.values()){
  const m=new T.InstancedMesh(geo,mat,rows.length);
  rows.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c)});
  m.receiveShadow=mat===rock;m.castShadow=m.receiveShadow&&geo===cube;
  m.computeBoundingSphere();m.matrixAutoUpdate=false;g.add(m);
 }
 return {update(west,east,time,view){
  const within=(x,z,r)=>!view||Math.hypot(view.x-x,view.z-z)<r;
  nursery.visible=within(-765,-820,730);
  westRoad.visible=within(-225,-1150,840);
  lower.visible=within(-430,-715,980);
  garden.visible=within(-1000,-900,1200);
  city.visible=within(550,-1340,900);
  stalls.visible=!!view&&Math.hypot(view.x+250,view.z+1160)<850;
  near.visible=west;shops.visible=east;
  clock.value=time*.001;
 }};
}
