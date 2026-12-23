// MIT · AI-assisted · Floor 045 scale study
import * as T from '../floor-041/three.module.min.js';
import {meadow} from './understory.js';
import {buildGardens} from './gardens.js';
import {buildMarket} from './market.js';
import {arrivalTilt,plateau,R,eye,roofY,places,roads,branches,trunks,lakes,waterColors,landingNear,canWalk,clearBlocks,height,ground,walk,clamp} from './map.mjs';
import {createAincradCinemaPipeline} from './cinema.js';
import {buildWorks} from './waterworks.js';
import {build} from './landscape.js';

const $=id=>document.getElementById(id);
const scene=new T.Scene();
const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
const canvas=renderer.domElement;
document.body.append(canvas);
canvas.tabIndex=0;
let boost=false,photo=false,tap=null;
function pixelRatio(){
 const normal=Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.25:1.55);
 // Bound the offscreen HDR buffers on high-density tablets.
 return boost?Math.max(normal,Math.min(devicePixelRatio,Math.sqrt(4194304/(innerWidth*innerHeight)))):normal;
}
renderer.setPixelRatio(pixelRatio());
const sun=new T.DirectionalLight(0xffedd0,2.15);
scene.background=new T.Color(0xc9e3eb);
const skyLight=new T.HemisphereLight(0xe4f3ff,0xc3ada0,1.55);
scene.add(skyLight,sun);
const ceiling=build(scene);
const atlas=new T.OrthographicCamera(-1,1,1,-1,1,20000);
const pov=new T.PerspectiveCamera(63,1,.095,8000);
const fog=new T.FogExp2(0xd1e4e7,.00042);
const cursor=new T.Vector3(),center=new T.Vector3(0,55,0);
const keys=new Set(),stick=new T.Vector2(),fingers=new Map();
let mode='map',yaw=0,tilt=0,zoom=1,span=1,place=0,fast=false,rise=0;
let refreshHud=true,named=true,gridOn=false,spacing=100,frames=0,elapsed=0,last=performance.now();
const market=buildMarket(scene);
const gardens=buildGardens(scene);
// Underground, walls and vault fully occlude distant districts. Keep
// the exterior active whenever the opening can enter the field of view.
const undergrowth=meadow(scene);
const outside=scene.children.filter(o=>o.isMesh||o.isGroup);
const works=buildWorks(scene);
let enclosed=false;
const hidden=[];
function enclosure(active){
 if(active===enclosed)return;
 enclosed=active;
 if(!active){
  for(const o of hidden)o.visible=true;
  hidden.length=0;
 }else for(const o of outside)if(o!==ceiling&&o.visible){hidden.push(o);o.visible=false}
}
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
const cinema=createAincradCinemaPipeline(renderer,pov);
if(!cinema)throw new Error('WebGL2 required for F045');
renderer.info.autoReset=false;
// Linear HDR sky and workshop window cards. Use one prefiltered probe for
// specular response, varying the intensity between outside and underground.
function skyProbe(){
 const w=256,h=128,data=new Float32Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=i/w,v=j/h,Y=Math.sin((v-.5)*Math.PI);
  const sky=Math.max(0,Y),horizon=Math.exp(-Math.abs(Y)*5);
  const sun=14*Math.exp(-((u-.57)**2+(v-.75)**2)*940);
  const panel=v>.52&&v<.73&&i%32<5?1.9:0;
  data.set([.15+.25*sky+.52*horizon+sun+panel,.13+.48*sky+.58*horizon+.85*sun+panel,.1+.76*sky+.6*horizon+.65*sun+.88*panel,1],4*(j*w+i));
 }
 const source=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
 source.mapping=T.EquirectangularReflectionMapping;source.needsUpdate=true;
 const pmrem=new T.PMREMGenerator(renderer),target=pmrem.fromEquirectangular(source);
 source.dispose();pmrem.dispose();return target;
}
const probe=skyProbe();
scene.environment=probe.texture;scene.environmentIntensity=.36;
renderer.shadowMap.autoUpdate=false;
sun.position.set(616,339,-1292);
sun.target.position.set(550,215,-1335);
scene.add(sun.target);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-113,right:113,bottom:-113,top:113,near:1,far:315});
sun.shadow.normalBias=.045;
sun.shadow.bias=-.0002;
$('district').onclick=()=>land(0);
$('variant').textContent=plateau?'花槽村 105 m':'花槽村 85 m';
$('variant').onclick=()=>{
 const url=new URL(location.href);
 url.searchParams.set('village',plateau?'low':'high');url.hash='map';location.assign(url);
};
const grid=new T.Group();
scene.add(grid);
function updateGrid(step){
 if(spacing===step&&grid.children.length)return;
 spacing=step;
 for(const m of [...grid.children]){m.geometry.dispose();m.material.dispose();grid.remove(m)}
 const pts=[];
 for(let a=-Math.floor((R-1)/step)*step;a<R;a+=step){
  const b=Math.sqrt(R*R-a*a);
  pts.push(a,275,-b,a,275,b,-b,275,a,b,275,a);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 grid.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0x112f3f,transparent:true,opacity:.42,depthTest:false})));
}
let cachedMap, dusk=false, shadowsDirty=true, alternate=null;
export function invalidate(){shadowsDirty=true;cachedMap=null}
export function setView(view){
 stop();alternate=view;cachedMap=null;
 scene.fog=view||mode==='map'?null:fog;
 grid.visible=!view&&gridOn&&mode==='map';
 if(!view&&mode==='walk'&&!canWalk(cursor.x,cursor.z))spawn(place);
 return mode==='map'?null:pov;
}
export function walkFrom(x,z,angle){
 land(0);
 if(canWalk(x,z)){
  cursor.set(x,height(x,z)+eye,z);
  yaw=angle;tilt=0;
 }
}
export {scene,canvas,market};
$('dusk').onclick=()=>{
 dusk=!dusk;
 $('dusk').ariaPressed=String(dusk);
 scene.background.setHex(dusk?0xe7b296:0xc9e3eb);
 skyLight.color.setHex(dusk?0x9cb5f0:0xe4f3ff);
 skyLight.intensity=dusk?1.08:1.55;
 sun.color.setHex(dusk?0xffb278:0xffedd0);
 sun.position.copy(sun.target.position).add(new T.Vector3(66,dusk?50:124,43));
 fog.color.setHex(dusk?0xd5a99c:0xd1e4e7);
 shadowsDirty=true;
 cachedMap=null;
};
function resize(){
 cachedMap=null;
 const w=innerWidth,h=innerHeight;
 if(renderer.getPixelRatio()!==pixelRatio())renderer.setPixelRatio(pixelRatio());
 renderer.setSize(w,h);alternate?.resize();pov.aspect=w/h;pov.fov=w<h?75:63;pov.updateProjectionMatrix();
 span=R*2/Math.min(w*.91,h*.79)/zoom;
 Object.assign(atlas,{left:-w*span/2,right:w*span/2,top:h*span/2,bottom:-h*span/2});
 atlas.updateProjectionMatrix();
 const step=span>3.4?500:span>.57?100:10;
 if(gridOn)updateGrid(step);
 const length=[10,20,50,100,200,500,1000,2000].find(n=>n/span>=58)||2000;
 $('scale').style.width=length/span+'px';$('scale').textContent=length>=1000?length/1000+' km':length+' m';
 $('grid').textContent=gridOn?'格線 '+step+' m':'格線';
}
function setZoom(v){zoom=clamp(v,1,105);resize()}
let town=false;
const routes=document.createElementNS('http://www.w3.org/2000/svg','svg');
routes.id='townRoutes';
routes.setAttribute('aria-hidden','true');
$('labels').before(routes);
function trace(rows,color,alpha){
 return rows.map(([a,b,c,d,w])=>`<path d="M${a} ${b}L${c} ${d}" stroke="${color}" stroke-opacity="${alpha}" stroke-width="${Math.max(w,10)}"/>`).join('');
}
function flowMarks(rows){
 return rows.map(([x,z,u,v,w])=>{
  const length=Math.hypot(u-x,v-z);
  if(length<85)return '';
  const a=(x+u)/2,b=(z+v)/2;
  if(lakes.some(([cx,cz,rx,rz])=>((a-cx)/rx)**2+((b-cz)/rz)**2<1))return '';
  const angle=Math.atan2(v-z,u-x)*180/Math.PI;
  return `<path transform="translate(${a} ${b}) rotate(${angle})" d="M-6 -5L4 0 -6 5" stroke="#103d65" stroke-width="3.5" stroke-linejoin="round"/><path transform="translate(${a} ${b}) rotate(${angle})" d="M-6 -5L4 0 -6 5" stroke="white" stroke-width="1.8"/>`;
 }).join('');
}
routes.innerHTML=`<defs><clipPath id="floorRim"><circle r="${R}"/></clipPath></defs><g clip-path="url(#floorRim)">`
 +trace(branches,waterColors.branch,.93)+trace(trunks,waterColors.main,.9)
 +lakes.map(([x,z,w,d])=>`<ellipse cx="${x}" cy="${z}" rx="${w}" ry="${d}" fill="${waterColors.main}"/>`).join('')
 +flowMarks([...branches,...trunks])+trace(roads,'#ffdd8c',.74)+'</g>';
function cityView(active){
 town=active;
 $('town').ariaPressed=String(active);
 routes.style.display=active?'block':'none';
 $('hint').textContent=active?'深藍主河與湖 · 淺藍支渠 · 白箭頭順流 · 金色道路':'拖曳平移 · 滾輪縮放 · 點地名落地';
}
$('town').onclick=()=>{
 if(town){resetMap();return}
 cityView(true);
 center.set(-70,70,-1040);
 setZoom(R*2/Math.min(innerWidth*.91,innerHeight*.79)*Math.min(innerWidth/2800,innerHeight/1720));
};
function resetMap(){cityView(false);center.set(0,55,0);setZoom(1)}
let travelled=0;
function spawn(index){
 travelled=0;
 place=index;
 refreshHud=true;
 const [,x,z,angle]=places[index];
 cursor.set(x,height(x,z)+eye,z);
 yaw=angle;tilt=arrivalTilt(index);
}
function stop(){
 keys.clear();fingers.clear();stick.set(0,0);rise=0;
 $('pad').firstElementChild.style.transform='';
}
function switchMode(next,teleport=false){

 stop();
 cachedMap=null;
 if(next==='walk'){
  if(!teleport&&mode==='fly'){
   const spot=landingNear(cursor.x,cursor.z);
   if(!spot)return;
   const [x,z]=spot;
   cursor.set(x,height(x,z)+eye,z);
   tilt=clamp(tilt,-.35,.35);travelled=0;refreshHud=true;
  }else if(teleport||mode!=='walk')spawn(place);
 }
 if(next==='fly'){
  if(mode==='map')cursor.set(center.x,Math.max(215,ground(center.x,center.z)+42),center.z);
  else if(mode==='walk')cursor.y=Math.max(cursor.y+65,ground(cursor.x,cursor.z)+8);
  yaw=0;tilt=-.55;
  if(mode==="walk"&&Math.hypot(cursor.x-160,cursor.z+1790)<25){
   cursor.y+=100; yaw=Math.atan2(cursor.x-10,cursor.z+1710);tilt=-.94;
  }
  if(Math.hypot(cursor.x,cursor.z)<165){
   cursor.set(0,(roofY+ground(0,0))/2,1080);tilt=0;
  }
 }
 if(next==='map')resetMap();
 mode=next;document.body.className=mode;
 grid.visible=gridOn&&mode==='map';ceiling.visible=mode!=='map';
 pov.far=mode==='walk'?2700:8000;
 pov.updateProjectionMatrix();
 fog.density=mode==='walk'?.00083:.00042;
 scene.fog=mode==='map'?null:fog;
 for(const b of document.querySelectorAll('[data-mode]'))b.ariaPressed=String(b.dataset.mode===mode);
 $('hint').textContent=mode==='map'?'拖曳平移 · 滾輪縮放 · 點地名落地':mode==='fly'?'WASD 移動 · Q / E 升降 · 拖曳轉向':'WASD 移動 · Shift 慢跑 · 拖曳轉向';
 $('speed').textContent=mode==='fly'?'高速':'慢跑';
 $('speed').ariaPressed='false';fast=false;
 $('town').hidden=$('grid').hidden=mode!=='map';
 if(mode!=='map')routes.style.display='none';
 $('reset').textContent=mode==='map'?'歸位':'返回';
}
function land(i){
 place=i;
 if($('dest').open)$('dest').close();
 switchMode('walk',true);
}
const labels=places.map(([name,x,z,,desc],i)=>{
 const row=document.createElement('button');
 row.innerHTML=name+'<span>X '+x+'　Z '+z+'</span>';
 row.title=desc;row.onclick=()=>land(i);$('list').append(row);
 const tag=document.createElement('button');tag.textContent=name;tag.onclick=()=>land(i);
 $('labels').append(tag);return tag;
});
const point=new T.Vector3();
function annotate(camera){
 const taken=[];
 // Order landmarks before adjacent shops. Hide overlapping tags on narrow screens.
 for(const i of [...(town?[25,15,23,1,24,17,18,20,5,3,22,19,21,16,0,2,4,6,7,8,9,10,11,12,13,14]:[6,0,4,5,24,25,23,7,3,11,13,9,12,8,10,14,1,2,15,16,17,18,19,20,21,22]),26,27,28,29,30,31,32,33]){
  const tag=labels[i],[name,x,z]=places[i];
  // Subterranean labels must not appear on the outside of the cliff.
  if(i>=30&&i<=32&&mode!=='map'&&!(cursor.x<184&&cursor.x>36&&Math.abs(cursor.z+234)<33&&cursor.y<55)){
   tag.hidden=true;continue;
  }
  const dist=Math.hypot(cursor.x-x,cursor.z-z);
  if(!named||(mode!=='map'&&(dist<(mode==="walk"&&i>=15?40:18)||dist>(mode==='walk'?450:1750)))){tag.hidden=true;continue}
  point.set(x,height(x,z)+(mode==='map'?3:Math.min(68,dist*.17)),z).project(camera);
  const a=(1+point.x)*innerWidth/2,b=(1-point.y)*innerHeight/2;
  const range=mode==='map'?'':' · '+Math.round(dist)+' m';
  if(tag.textContent!==name+range)tag.textContent=name+range;
  const w=name.length*7+13+range.length*3.7;
  const covered=taken.some(([x,y,r])=>Math.abs(a-x)<r+w&&Math.abs(b-y)<35);
  tag.hidden=covered||point.z>1||point.z< -1||a<w||a>innerWidth-w||
    b<84||b>innerHeight-55||(a>innerWidth-w-86&&b<380);
  if(!tag.hidden){
   tag.style.left=a+'px';tag.style.top=b+'px';taken.push([a,b,w]);
  }
 }
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>switchMode(b.dataset.mode);
$('tags').onclick=()=>{$('tags').ariaPressed=String(named=!named)};
$('grid').onclick=()=>{
 gridOn=!gridOn;grid.visible=gridOn;$('grid').ariaPressed=String(gridOn);resize();
};
$('speed').onclick=()=>{$('speed').ariaPressed=String(fast=!fast)};
$('jump').onclick=()=>{stop();$('dest').showModal()};
$('close').onclick=()=>$('dest').close();
$('reset').onclick=()=>switchMode('map');
$('plus').onclick=()=>setZoom(zoom*1.6);
$('minus').onclick=()=>setZoom(zoom/1.6);
function returnFocus(e){
 if(!alternate&&e.target.closest?.('button')&&!document.querySelector('dialog[open]'))canvas.focus({preventScroll:true});
}
document.addEventListener('click',returnFocus);
window.onresize=resize;window.onblur=stop;
function setPhoto(active){
 stop();tap=null;photo=active;
 canvas.focus({preventScroll:true});
 document.body.toggleAttribute('data-photo',active);
 grid.visible=!photo&&gridOn&&mode==='map';
 cachedMap=null;refreshHud=true;
}
$('settings').onclick=()=>{stop();$('options').showModal()};
$('dismiss').onclick=()=>$('options').close();
$('photo').onclick=()=>{$('options').close();setPhoto(true)};
$('boost').onclick=()=>{
 boost=!boost;
 $('boost').ariaPressed=String(boost);
 $('boost').firstElementChild.textContent=boost?'開啟':'關閉';
 resize();invalidate();
};
const editable=el=>el?.isContentEditable||el?.matches?.('input,textarea,select');
function lostFocus(){
 if(document.hidden||editable(document.activeElement))stop();
}
document.addEventListener('visibilitychange',lostFocus);
document.addEventListener('focusin',lostFocus);
window.onkeydown=e=>{
 if(alternate||e.isComposing||e.keyCode===229||!document.hasFocus()||document.hidden||
    document.querySelector('dialog[open]')||editable(document.activeElement)||e.composedPath().some(editable))return;
 if(![canvas,document.body].includes(document.activeElement))return;
 if(e.code==='KeyP'||photo&&e.code==='Escape'){
  if(!e.repeat)setPhoto(!photo);
  e.preventDefault();return;
 }
 keys.add(e.code);
};
window.onkeyup=e=>keys.delete(e.code);
canvas.onwheel=e=>{if(!alternate&&mode==='map')setZoom(zoom*Math.exp(-e.deltaY*.0015))};
canvas.onpointerdown=e=>{
 if(alternate)return;
 canvas.focus({preventScroll:true});
 tap=photo&&!fingers.size?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
 canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY));
};
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
canvas.onpointerup=e=>{
 if(tap?.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<7)setPhoto(false);
 tap=null;
};
canvas.onpointermove=e=>{
 if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>=7)tap=null;
 const p=fingers.get(e.pointerId);if(!p)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(mode==='map'){
  if(fingers.size===2){
   const other=[...fingers.values()].find(q=>q!==p);
   const before=p.distanceTo(other);
   if(before>1)setZoom(zoom*Math.hypot(e.clientX-other.x,e.clientY-other.y)/before);
  }else{
   center.x=clamp(center.x-dx*span,-R,R);
   center.z=clamp(center.z-dy*span,-R,R);
  }
 }else{
  yaw-=dx*.005;tilt=clamp(tilt-dy*.005,-1.5,1.5);
 }
 p.set(e.clientX,e.clientY);
};
const pad=$('pad');
function steer(e){
 const b=pad.getBoundingClientRect();
 stick.set((e.clientX-b.left-55)/35,(e.clientY-b.top-55)/35).clampLength(0,1);
 pad.firstElementChild.style.transform='translate('+stick.x*35+'px,'+stick.y*35+'px)';
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);steer(e)};
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))steer(e)};
pad.onlostpointercapture=()=>{stick.set(0,0);pad.firstElementChild.style.transform=''};
for(const id of ['up','down']){
 $(id).onpointerdown=e=>{$(id).setPointerCapture(e.pointerId);rise=id==='up'?1:-1};
 $(id).onlostpointercapture=()=>rise=0;
}
const dir=new T.Vector2(),zero=new T.Vector2(),key=s=>+keys.has(s);
function travel(dt){
 const quick=fast||key('ShiftLeft')||key('ShiftRight');
 const speed=mode==='fly'?(quick?320:88):(quick?3.9:1.65);
 yaw+=(key('ArrowLeft')-key('ArrowRight'))*dt*1.65;
 dir.set(key('KeyD')-key('KeyA'),key('KeyS')-key('KeyW')+key('ArrowDown')-key('ArrowUp'))
    .add(stick).clampLength(0,1).rotateAround(zero,-yaw).multiplyScalar(dt*speed);
 if(mode==='walk'){
  const x0=cursor.x,z0=cursor.z;
  walk(cursor,dir.x,dir.y);
  travelled+=Math.hypot(cursor.x-x0,cursor.z-z0);
  cursor.y=T.MathUtils.damp(cursor.y,height(cursor.x,cursor.z)+eye,24,dt);
 }else{
  cursor.x+=dir.x;cursor.z+=dir.y;
  const ratio=Math.max(1,Math.hypot(cursor.x,cursor.z)/(R+230));
  cursor.x/=ratio;cursor.z/=ratio;
  cursor.y=clamp(cursor.y+(key('KeyE')-key('KeyQ')+rise)*dt*speed,ground(cursor.x,cursor.z)+4,roofY);
 }
 pov.position.copy(cursor);pov.rotation.set(tilt,yaw,0,'YXZ');
}
// r170 has no Timer. Both paths use the animation timestamp, capped at 50 ms.
const timer=T.Timer?new T.Timer():null;
let district='city';
const lightTargets={city:[550,215,-1335],west:[-1000,100,-910],court:[590,131,-565],
 docks:[-860,11,1550],marsh:[-820,16,1020],gauge:[-820,11,1220],entry:[186,48,-234]};
function lightDistrict(next,target=lightTargets[next]){
 if(district===next)return;
 district=next;
 shadowsDirty=true;
 sun.target.position.set(...target);
 sun.position.copy(sun.target.position).add(new T.Vector3(66,dusk?50:124,43));
}
function frame(now){
 timer?.update(now);
 const dt=Math.min(.05,timer?.getDelta()??(now-last)/1000);elapsed+=(now-last)/1000;last=now;frames++;

 if(alternate){
  if(!alternate.needsFrame())return;
  enclosure(false);ceiling.userData.frontages(alternate.camera?.position||cursor);undergrowth(null);works.update(null,false,dusk);
  lightDistrict('city');
  gardens.update(false,false,now);
  market.base.visible=true;market.detail.visible=true;
  if(shadowsDirty){renderer.shadowMap.needsUpdate=true;shadowsDirty=false}
  renderer.info.reset();renderer.render(scene,alternate.camera);
  return;
 }
 const map=mode==='map',camera=map?atlas:pov;
 if(map){
  const signature=[center.x,center.z,named].join(',');
  if(cachedMap===signature){elapsed=0;frames=0;return}
  cachedMap=signature;
  if(town){
   const w=innerWidth*span,h=innerHeight*span;
   routes.setAttribute('viewBox',[center.x-w/2,center.z-h/2,w,h].join(' '));
  }
  atlas.position.set(center.x,8000,center.z+.001);atlas.lookAt(center);
 }else if(!$('dest').open&&!$('options').open){
  const steps=Math.max(1,Math.ceil(dt*60));
  for(let i=0;i<steps;i++)travel(dt/steps);
 }
 enclosure(false);
 const close=!map&&Math.hypot(cursor.x-550,cursor.z+1340)<520;
 market.base.visible=map||Math.hypot(cursor.x-550,cursor.z+1340)<1050;
 market.detail.visible=close;
 const village=!map&&Math.hypot(cursor.x+1000,cursor.z+900)<400;
 gardens.update(village,close,now,map?null:cursor);
 ceiling.userData.flow.value=now*.001;
 ceiling.userData.frontages(map?null:cursor,map?null:camera,boost);
 const occluded=mode==='walk'&&cursor.x<170&&cursor.x>36&&Math.abs(cursor.z+234)<33&&cursor.y<54&&Math.sin(yaw)>.23;
 undergrowth(mode==='walk'&&!occluded?cursor:null);
 works.update(map?null:cursor,mode==='walk',dusk,now,occluded);
 if(!map){
  const local=Object.keys(lightTargets).find(k=>{
   const [x,,z]=lightTargets[k];
   return Math.hypot(cursor.x-x,cursor.z-z)<70;
  });
  if(local)lightDistrict(local);
  else{
   const x=Math.round(cursor.x/64)*64,z=Math.round(cursor.z/64)*64;
   lightDistrict(x+','+z,[x,ground(x,z),z]);
  }
 }
 if(!map&&shadowsDirty){renderer.shadowMap.needsUpdate=true;shadowsDirty=false}
 const underground=mode==='walk'&&cursor.x<179&&cursor.x>36&&Math.abs(cursor.z+234)<33&&cursor.y<54;
 enclosure(occluded);
 skyLight.intensity=underground?(dusk?.22:.35):(dusk?1.04:1.47);
 sun.intensity=underground?.28:(dusk?1.55:2.15);
 scene.environmentIntensity=underground?.15:(dusk?.24:.38);
 renderer.info.reset();
 if(map)renderer.render(scene,camera);
 else{
  cinema.setMood(dusk?'dusk':'day');
  cinema.render(scene);
 }
 if(refreshHud||elapsed>.1||map)annotate(camera);
 if(refreshHud||map||elapsed>.45||!$('fps').textContent){
  refreshHud=false;
 canvas.dataset.calls=renderer.info.render.calls;
 canvas.dataset.triangles=renderer.info.render.triangles;
  const p=map?center:cursor;
  const closest=places.reduce((a,b)=>Math.hypot(a[1]-p.x,a[2]-p.z)<Math.hypot(b[1]-p.x,b[2]-p.z)?a:b);
  $('name').textContent=map?(town?'澄階 · 城區水路':'直徑 5.6 km · 24.63 km²'):closest[0];
  $('coords').textContent='X '+Math.round(p.x)+'　Y '+(map?ground(p.x,p.z):p.y).toFixed(1)+'　Z '+Math.round(p.z);
  $('fps').textContent=map?'北 ↑　中心地面':(mode==='fly'?'自由飛行':'已走 '+Math.round(travelled)+' m')+' · '+Math.round(frames/Math.max(.01,elapsed))+' FPS · '+renderer.info.render.calls+' calls';
  elapsed=0;frames=0;
 }
}
spawn(0);switchMode('map');renderer.setAnimationLoop(frame);

let disposed=false;
function leave(event){if(!event.persisted)dispose()}
window.addEventListener('pagehide',leave);
export function dispose(){
 if(disposed)return;
 disposed=true;
 alternate=null;
 renderer.setAnimationLoop(null);
 document.removeEventListener('visibilitychange',lostFocus);
 document.removeEventListener('focusin',lostFocus);
 document.removeEventListener('click',returnFocus);
 window.removeEventListener('pagehide',leave);
 window.onkeydown=window.onkeyup=window.onresize=window.onblur=null;
 stop();
 for(const el of document.querySelectorAll('button,#pad,canvas')){
  el.onclick=el.onpointerdown=el.onpointerup=el.onpointermove=el.onlostpointercapture=el.onwheel=null;
 }
 $('labels').replaceChildren();
 $('list').replaceChildren();
 if($('options').open)$('options').close();
 document.body.removeAttribute('data-photo');
 if($('dest').open)$('dest').close();
 const resources=new Set();
 scene.traverse(o=>{
  if(o.isInstancedMesh)o.dispose();
  if(o.geometry)resources.add(o.geometry);
  if(o.material)resources.add(o.material);
  if(o.material?.map?.isCanvasTexture)resources.add(o.material.map);
 });
 for(const resource of resources)resource.dispose();
 cinema.dispose();probe.dispose();works.dispose();
 sun.shadow.dispose();
 scene.clear();
 clearBlocks();
 timer?.dispose();
 renderer.dispose();
 canvas.remove();
 routes.remove();
 return {...renderer.info.memory};
}
