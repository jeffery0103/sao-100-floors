import {nature} from './nature.js';
import * as T from 'three';
import {AincradSky,loadPreset,loadSkyData} from '../../shared/sky/sky-render.js';
import {validatePreset,jstToMs} from '../../shared/sky/sky-core.js';
import {createAincradCinemaPipeline} from '../floor-001/aincrad-lighting.js';
import {mountDesktop} from '../../shared/desktop-input/desktop.mjs';
import {createExploration} from '../../shared/exploration/exploration.js';
import {spawn,look,step} from './movement.mjs';
import {area} from './layout.mjs';
import {residents} from './residents.js';
import {createDynres,enabled} from '../../shared/dynres/dynres.js';
import {build} from './world.js';

export async function boot(){
  const $=q=>document.querySelector(q), canvas=$('canvas'), panel=$('section');
  const query=new URLSearchParams(location.search);
  const studio=query.get('studio')==='1', dev=query.get('dev')==='1';
  let en=query.get('lang')==='en', playing=false, finished=false, atGate=false, raf,last;
  const mobile=matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints>0;
  const renderer=new T.WebGLRenderer({canvas,antialias:false});
  renderer.info.autoReset=false;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const camera=new T.PerspectiveCamera(67,1,.055,1800);
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0xd4dfdf,.013);
  const sun=new T.DirectionalLight(), hemi=new T.HemisphereLight();
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(mobile?1024:2048);
  Object.assign(sun.shadow.camera,{left:-42,right:42,bottom:-42,top:42,near:1,far:170});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00025;
  sun.shadow.normalBias=.027;
  sun.target.position.z=-18;
  scene.add(sun,sun.target,hemi);
  const [preset,,disposeSigns]=await Promise.all([loadPreset('./sky.json'),loadSkyData(),build(scene,studio)]);
  const errors=validatePreset(preset);
  if(errors.length) throw Error(errors.join(', '));
  const sky=new AincradSky({scene,camera,renderer,preset,quality:mobile?'minimal':'low',reduceFlicker:true,progressive:false});
  const pipeline=createAincradCinemaPipeline(renderer,camera);
  if(!pipeline)throw Error('Cinema requires WebGL 2');
  const wind=query.get('wind')!=='0'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const garden=nature(scene,mobile,wind);
  const locals=residents(scene,mobile);
  const p={...spawn}, keys=new Set(), pad=$('#pad');
  let map=createExploration({storage:null}), drag=null, stick=null, sx=0,sy=0;
  const tr=(zh,english)=>en?english:zh;
  const names={
    gate:['南城門','South Gate'],street:['補給街','Supply Street'],square:['補給廣場','Supply Square'],
    board:['退路告示板','Notice Board'],inn:['琥珀鑰匙旅舍','The Amber Key'],room:['旅舍客房','Guest Room']
  };
  let zone='gate',visited=false;
  function ui(){
    document.documentElement.lang=en?'en':'zh-Hant';
    $('#lang').textContent=tr('EN','中文');
    $('#place').textContent=tr(...names[zone]);
    $('#title').textContent=zone==='gate'?tr('卡姆戴特南城門','Kamdet · South Gate'):tr(...names[zone]);
    $('#hint').textContent=(mobile?tr('左側圓盤移動，拖曳轉向。','Move with the pad. Drag to look. '):
      tr('WASD 移動，Shift 奔跑，拖曳轉向，Esc 暫停。','WASD to move, Shift to run, drag to look, Esc to pause. '))+
      tr('穿過補給街，從引路碑右邊前往藍色招牌的旅舍。','Follow the avenue past the right side of the waystone to the inn with the blue sign.');
    $('#start').textContent=atGate||p.z!==spawn.z?tr('繼續探索','Resume'):tr('開始探索','Explore');
    $('#reset').textContent=tr('重新出發','Restart');
    $('#pause').ariaLabel=tr('暫停','Pause');
    $('#status').textContent='v0.2.0-alpha.3  ·  '+(studio?'Studio GLB':tr('程序建模','Procedural'));
    const tips={
      gate:tr('穿過中央拱門','Pass through the arch'),
      street:tr('沿商店街前往補給廣場','Follow the shops to Supply Square'),
      square:visited?'':tr('廣場北側 · 尋找藍色 INN 招牌','North side · Look for the blue INN sign'),
      board:tr('測繪進度　／　隊伍招募　／　退路確認：誰守門？誰斷後？','Survey  /  Parties  /  Retreat · Who holds the door? Who covers the rear?'),
      inn:visited?'':tr('瑪蓮 · 客房在櫃檯東側，爐邊有熱麵包。','Maren · Room east of the desk. Fresh loaves near the fire.'),
      room:tr('已找到客房 · 原路返回廣場','Guest room found · Retrace your steps to the square')
    };
    $('#goal').textContent=playing?tips[zone]:'';
    panel.hidden=playing;
    $('#pause').hidden=$('#aim').hidden=!playing;
    pad.hidden=!playing||!mobile;
  }
  function clearInput(){
    keys.clear();drag=stick=null;sx=sy=0;
    $('i').style.transform='';
  }
  function pause(){
    if(!playing)return;
    playing=false;dyn.reset(performance.now());input.reset('pause');ui();
  }
  const input=mountDesktop({
    canvas,floor:74,active:()=>playing,present:()=>{},
    onError(e){pause();$('#status').textContent=e.message;console.error(e)},
    adapter:{reset:clearInput,dispatch(e){
      if(e.id==='ui.back'){pause();return 'accepted'}
      if(!['move.left','move.right','move.forward','move.back','move.sprint'].includes(e.id))return 'unsupported';
      if(['hold','start'].includes(e.phase))keys.add(e.id);
      else keys.delete(e.id);
      return 'accepted';
    }}
  });
  function start(){
    playing=true;last=performance.now();dyn.reset(last);ui();canvas.focus({preventScroll:true});
  }
  $('#start').onclick=start;
  $('#reset').onclick=()=>{
    Object.assign(p,spawn);finished=atGate=visited=false;zone='gate';locals.reset();garden.reset();
    map=createExploration({storage:null});clearInput();start();
  };
  $('#lang').onclick=()=>{en=!en;ui();if(playing)canvas.focus()};
  $('#pause').onclick=pause;
  const controller=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
  on(window,'blur',pause);
  on(document,'visibilitychange',()=>{if(document.hidden)pause()});
  on(canvas,'pointerdown',e=>{
    if(!playing||drag||e.button!==0)return;
    canvas.focus();canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  on(canvas,'pointermove',e=>{
    if(!playing||drag?.id!==e.pointerId)return;
    look(p,e.clientX-drag.x,e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  on(canvas,'lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null});
  function joystick(e){
    if(stick!==e.pointerId)return;
    const b=pad.getBoundingClientRect(),x=e.clientX-b.left-56,y=e.clientY-b.top-56;
    const n=Math.max(36,Math.hypot(x,y));
    sx=x/n;sy=-y/n;
    $('i').style.transform='translate('+sx*36+'px,'+(-sy*36)+'px)';
  }
  on(pad,'pointerdown',e=>{
    if(stick!==null)return;
    e.preventDefault();canvas.focus();stick=e.pointerId;pad.setPointerCapture(stick);joystick(e);
  });
  on(pad,'pointermove',joystick);
  on(pad,'lostpointercapture',()=>{stick=null;sx=sy=0;$('i').style.transform=''});
  const ratio=()=>Math.min(devicePixelRatio,mobile?1:1.25);
  const dyn=createDynres({on:enabled(query.get('dynres')),apply:k=>renderer.setPixelRatio(ratio()*k)});
  function resize(){
    dyn.reset(performance.now());
    renderer.setPixelRatio(ratio()*dyn.scale);
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  resize();on(window,'resize',resize);
  const epoch=jstToMs(2026,9,22,15,15);
  let samples=0,stamp=0,fps=0;
  function draw(now){
    const elapsed=now-(last??now);
    const dt=Math.max(0,Math.min(.05,(now-(last??now))/1000));last=now;
    input.tick();
    if(playing&&document.activeElement===canvas&&!document.hidden){
      dyn.sample(now,elapsed);
      step(p,sx+keys.has('move.right')-keys.has('move.left'),
        sy+keys.has('move.forward')-keys.has('move.back'),dt,keys.has('move.sprint'));
      const next=area(p.x,p.z);
      if(!atGate&&p.z<-.9){atGate=true;map.enterFloor(74,'floor-074-kamdet')}
      if(atGate&&!finished&&Math.hypot(p.x,p.z+28)<4.2){
        finished=true;map.walk(74,'south-avenue');
      }
      if(zone!==next){
        zone=next;
        if(zone==='room'&&!visited){visited=true;map.walk(74,'amber-key')}
        ui();
      }
      locals.update(dt,p);garden.update(dt);
    }
    camera.position.set(p.x,1.64,p.z);
    camera.rotation.set(p.pitch,p.yaw,0,'YXZ');
    locals.outline.update(dt,camera,innerWidth,innerHeight);
    renderer.info.reset();
    sky.update(epoch,dt);
    sky.applyLighting({sun,hemi,distance:76});
    scene.fog.color.copy(sky.lighting.fogColor);
    pipeline.render(scene,camera);
    samples++;
    if(now-stamp>=1000){
      fps=Math.round(samples*1000/(now-stamp));stamp=now;samples=0;
      if(dev)$('pre').textContent=fps+' fps · '+renderer.info.render.calls+' calls · '+renderer.info.render.triangles+' tris · '+Math.round(dyn.scale*100)+'% · '+locals.count+(locals.enhanced?' S28+':' S28');
    }
    raf=requestAnimationFrame(draw);
  }
  $('#start').hidden=$('#reset').hidden=false;
  ui();draw(performance.now());
  if(dev){
    $('pre').hidden=false;
    window.__demo={renderer,scene,camera,state:()=>({...p,finished,atGate,playing,wind,windTime:garden.clock.value,fps,zone,visited,scale:dyn.scale,enhanced:locals.enhanced}),people:locals.snapshot,
      setView({camera:v}){
        pause();camera.position.fromArray(v.position);
        camera.lookAt(...v.target);
        Object.assign(p,{x:v.position[0],z:v.position[2],pitch:camera.rotation.x,yaw:camera.rotation.y});
        zone=area(p.x,p.z);ui();panel.hidden=true;
      }};
  }
  if(dev&&query.has('view')){
    const {views}=await (await fetch('./tests/views.json')).json();
    const shot=views.find(v=>v.name===query.get('view'));
    if(shot)window.__demo.setView(shot);
  }
  on(window,'pagehide',e=>{
    pause();if(e.persisted)return;
    cancelAnimationFrame(raf);input.dispose();controller.abort();
    garden.dispose();locals.dispose();disposeSigns();sky.dispose();pipeline.dispose();sun.shadow.dispose();
    scene.traverse(o=>{if(o.isInstancedMesh){o.dispose();o.geometry.dispose();o.material.dispose()}});
    renderer.dispose();if(dev)delete window.__demo;
  });
}
