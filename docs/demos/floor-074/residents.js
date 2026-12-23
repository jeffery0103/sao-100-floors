import * as T from 'three';
import {createOutline} from '../../shared/outline/outline.js';
import {character,portrait} from './character.js';
import {population,enhanced} from './life.mjs';

export function residents(scene,mobile,map=portrait()){
  let sim=population(mobile),clock=0;
  const count=sim.people.length;
  const outline=createOutline(T,{level:mobile?'phone':'desktop',near:2,far:4,cull:mobile?4:6});
  const mat=new T.MeshToonMaterial({vertexColors:true,map,emissive:0x170e15});
  const disk=new T.InstancedMesh(new T.CircleGeometry(.32,16).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,opacity:.26,color:0x321b1a,depthWrite:false}),count);
  disk.frustumCulled=false;scene.add(disk);
  const matrix=new T.Matrix4();
  const cast=sim.people.map((m,i)=>{
    const actor=character(i,m.maren,mat);
    scene.add(actor.mesh);outline.add(i,actor.mesh,{width:1.1,color:0x261a31});
    return {...actor,height:m.maren?1:.92+(i*7%13)*.012,phase:0,walk:0,wave:0};
  });
  function sync(dt){
    sim.people.forEach((m,i)=>{
      const a=cast[i],mesh=a.mesh;
      const pace=m.mode&&m.mode!=='walk'?0:m.pace??m.speed??0;
      const k=dt?1-Math.exp(-10*dt):1;
      a.walk+=(Math.min(1,pace/1.25)-a.walk)*k;
      const greeting=m.clip==='Wave'||(m.maren&&clock%9<1.6);
      a.wave+=((greeting?1:0)-a.wave)*k;
      a.phase+=dt*pace*5.4;
      a.pose(clock,a.phase,a.walk,a.wave);
      mesh.position.set(m.x,m.maren ? .025:0,-m.y);
      mesh.rotation.y=m.yaw;mesh.scale.setScalar(a.height*(m.fade??1));
      mesh.visible=mesh.scale.x>.01;
      disk.setMatrixAt(i,matrix.makeScale(mesh.scale.x,1,mesh.scale.x*.75).setPosition(m.x,.018,-m.y));
    });
    disk.instanceMatrix.needsUpdate=true;
  }
  sync(0);
  return {count,outline,enhanced,snapshot:()=>sim.people.map(m=>[m.x,-m.y,m.yaw]),
    update(dt,p){clock+=dt;sim.update(dt,p);sync(dt)},
    reset(){clock=0;sim=population(mobile);for(const a of cast)a.phase=0;sync(0)},
    dispose(){
      outline.dispose();
      for(const {mesh} of cast){mesh.removeFromParent();mesh.skeleton.dispose();mesh.geometry.dispose()}
      disk.removeFromParent();disk.geometry.dispose();disk.material.dispose();disk.dispose();mat.dispose();map.dispose();
    }};
}
