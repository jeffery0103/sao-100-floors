import {mineral} from './nature.js';
// Static scenery. Gate proportions and palette adapted from the author's
// Studio v0.1.0 build_kit.py. The optional local kit uses the original meshes.
import * as T from 'three';
import {GLTFLoader} from '../floor-010/vendor/loaders/GLTFLoader.js';
import {wings,houses,lamps} from './movement.mjs';

import {market,signPainter} from './market.js';
import {inn} from './inn.js';

export async function build(scene,studio){
  let seed=7401;
  const rand=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const stone=['#b49a80','#c4aa8e','#ad937b','#a28775','#ceb397'];
  const trim='#e6cba3', wood='#553729', slate='#29485a', gold='#ebaf51';
  const pick=a=>a[Math.floor(rand()*a.length)];
  const batches=new Map(), box=new T.BoxGeometry(), cone=new T.ConeGeometry(.5,1,9);
  const bush=new T.DodecahedronGeometry(.5), pole=new T.CylinderGeometry(.5,.5,1,8);
  const temp=new T.Object3D();
  function add(geo,color,x,y,z,w,h,d,rz=0,ry=0,rx=0,shadow=true){
    temp.position.set(x,y,z);
    temp.rotation.set(rx,ry,rz,'YXZ');
    temp.scale.set(w,h,d);
    temp.updateMatrix();
    if(!batches.has(geo)) batches.set(geo,[[],[]]);
    batches.get(geo)[+shadow].push([temp.matrix.clone(),new T.Color(color)]);
  }
  const block=(...args)=>add(box,...args);
  const flat=(...args)=>add(box,...args,0,0,0,false);
  function courses(cx,span,depth,rows,H){
    block('#766052',cx,H/2,0,span-.04,H-.02,depth-.08);
    for(let j=0;j<rows;j++){
      let a=0;
      while(a<span-.01){
        let w=(j%2 && !a)?.34:.54+rand()*.35;
        if(span-a-w<.27) w=span-a;
        block(pick(stone),cx+a+w/2-span/2,(j+.5)*H/rows,0,w-.015,H/rows-.014,depth+rand()*.04);
        a+=w;
      }
    }
  }
  if(studio){
    const loader=new GLTFLoader();
    // Only two fixed kit paths served by the optional workspace launcher.
    for(const [id,xs] of [['courtyard-gate',[0]],['dry-stone-wall',wings]]){
      const {scene:root}=await loader.loadAsync('./kit/'+id+'.glb');
      root.updateMatrixWorld(true);
      // Combine by vertex colour for these two untextured static Studio assets.
      const pos=[],norm=[],rgb=[];
      root.traverse(o=>{
        if(!o.isMesh)return;
        if(o.material.map || Array.isArray(o.material)) throw Error('Unexpected Studio material');
        const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        pos.push(...g.attributes.position.array);
        norm.push(...g.attributes.normal.array);
        for(let k=0;k<g.attributes.position.count;k++)rgb.push(...o.material.color.toArray());
        g.dispose();o.geometry.dispose();o.material.dispose();
      });
      const geo=new T.BufferGeometry();
      for(const [key,a] of [['position',pos],['normal',norm],['color',rgb]])
        geo.setAttribute(key,new T.Float32BufferAttribute(a,3));
      for(const x of xs)add(geo,'white',x,0,0,1,1,1);
    }
  }else{
    for(const x of wings){
      courses(x,4,.43,5,1.1);
      for(let i=0;i<8;i++)block(pick(stone),x-1.75+i*.5,1.14,0,.49,.15,.54);
    }
    for(const s of [-1,1]){
      const x=s*2.65;
      courses(x,1.5,1.35,15,5);
      for(const y of [.18,2.55,4.95])block(trim,x,y,0,1.74,.22,1.56);
      for(const z of [-.43,.43])block('#bca38d',x,5.41,z,1.45,.75,.53);
      courses(s*4.65,2.5,.75,9,2.65);
      block(trim,s*4.65,2.7,0,2.62,.2,.94);
      for(let j=0;j<3;j++)block('#ab8b71',s*(3.65+j*.98),3.02,0,.52,.6,.76);
    }
    for(let i=0;i<15;i++){
      const a=(i+.5)*Math.PI/15;
      const shape=new T.Shape();
      for(const [j,r] of [[0,1.9],[0,2.37],[1,2.37],[1,1.9]]){
        const angle=(i+j)*Math.PI/15+(j?-.003:.003);
        shape[j===0&&r===1.9?'moveTo':'lineTo'](r*Math.cos(angle),r*Math.sin(angle));
      }
      const geo=new T.ExtrudeGeometry(shape,{depth:1.3,bevelSegments:1,bevelSize:.008,bevelThickness:.015});
      add(geo,i===7?trim:pick(stone),0,2.7,-.65,1,1,i===7?1.08:1);
    }
    block(trim,0,5.21,0,4.2,.23,1.36);
    for(let i=-1;i<=1;i++)block('#b69b81',i*1.26,5.65,0,.75,.69,1.18);
  }

  // Continuous recessed mortar closes the gaps in both sets of arch stones.
  const back=new T.Shape();
  back.moveTo(-2.25,2.7);back.lineTo(-1.915,2.7);
  back.absarc(0,2.7,1.915,Math.PI,0,true);
  back.lineTo(2.25,2.7);back.lineTo(2.25,5.15);back.lineTo(-2.25,5.15);
  add(new T.ExtrudeGeometry(back,{depth:1.16,bevelEnabled:false,curveSegments:24}),
    '#816650',0,0,-.58,1,1,1);
  const signs=signPainter(scene);
  const kit={block,flat,rod:(...a)=>add(pole,...a),ball:(...a)=>add(bush,...a),paint:signs.paint,scene,pick};
  market(kit);inn(kit);const disposeSigns=signs.finish();

  // Enamel and brass town pennants, mirrored on both approaches.
  for(const s of [-1,1])for(const f of [-1,1]){
    const x=s*2.65;
    block(wood,x,4.68,f*.83,1.22,.08,.1);
    block(slate,x,3.55,f*.85,.92,2.18,.045);
    for(const side of [-1,1])block(gold,x+.4*side,3.55,f*.88,.022,2.16,.02);
    block(gold,x,3.65,f*.9,.47,.47,.03,.785);
    block(slate,x,3.65,f*.925,.32,.32,.03,.785);
    block(gold,x,3.65,f*.95,.08,1.45,.025);
    block(gold,x,2.57,f*.89,.9,.045,.025);
  }
  // Three brass cross finials on the Kamdet skyline.
  for(const x of [-2.65,0,2.65]){
    const y=x===0?6.48:6.12;
    block(wood,x,y-.38,0,.17,1.16,.16);
    block(gold,x,y,0,.1,1.03,.13);
    block(gold,x,y+.1,0,.68,.11,.13);
    block(gold,x,y+.1,0,.27,.27,.17,.785);
  }
  // Pavement and grass share the y=0 walking plane.
  flat('#8e965a',0,-.16,-18,180,.28,176);
  flat('#816e5e',0,-.06,-26,39,.1,52);
  for(let j=0;j<92;j++){
    const z=16.5-j*.75,n=z>0?3:z> -21?9:18;
    for(let i=-n;i<=n;i++){
      const band=Math.abs(i)===4||Math.abs(i)===8||j===50||j===68;
      const c=band?pick(['#94745b','#997a65']):pick(['#c6b297','#beaa94','#ae9a87','#b6a087']);
      flat(c,i,-.05,z,.986,.1,.737);
    }
    for(const side of [-1,1])flat(trim,side*3.58,-.043,z,.155,.1,.74);
  }
  // Inlaid brass compass paving surrounding the waystone.
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32;
    for(const r of [3.6,3.94])block(i%4?slate:gold,Math.sin(a)*r,.007,-28+Math.cos(a)*r,.095,.009,.33,0,a);
  }
  for(const [x,z] of houses){
    const s=Math.sign(x),h=z===-8?5.2:z===-17?4.66:3.9, tile=pick(['#a7462f','#bf5838','#8d4034']);
    block(pick(['#edcf9d','#dca06d','#dbb68f','#da926b']),x,h/2,z,7,h,7.8);
    for(const y of [.4,2.65,h])block(wood,x,y,z,7.22,.17,7.95);
    for(let k=-1;k<=1;k++){
      block(wood,x-s*3.56,h/2,z+k*3.76,.22,h,.18);
      for(const y of [1.6,h-1]){
        block(slate,x-s*3.56,y,z+k*2.25,.12,1.15,.9);
        block(trim,x-s*3.64,y,z+k*2.25,.08,1.2,.065);
        block(wood,x-s*3.66,y-.62,z+k*2.25,.28,.12,1.1);
      }
    }
    block(wood,x-s*3.57,1,z, .18,2.2,1.45);
    for(const a of [-1,1]){
      block(tile,x+a*1.98,h+1,z,4.83,.22,8.4,-a*.56);
      for(let j=0;j<11;j++)block('#d07a4d',x+a*j*.41,h+2.34-j*.257,z,.11,.105,8.42);
    }
    block('#9d694c',x+1,h+2,z+2,.75,2.8,.8);
    block(trim,x+1,h+3.45,z+2,.9,.2,.96);
    // End gables
    for(let j=0;j<14;j++)block('#dec092',x,h+.08+j*.15,z,7-j*.49,.16,7.78);
    for(const sign of [-1,1]){
      const face=z+sign*3.95;
      for(let k=-1;k<=1;k++){
        const u=x+2.35*k;
        block(wood,u,h*.5,face,.14,h,.15);
        block(wood,u,h+.57,face,.12,k===0?2.92:.55,.12);
      }
      for(const a of [-1,1]){
        const u=x+1.18*a;
        block(wood,x+1.7*a,h+.97,face,4.04,.14,.16,-a*.55);
        for(const y of [1.55,h-1.15]){
          block(wood,u,y,face,1.15,1.5,.16);
          block('#43606a',u,y,face+.085*sign,.94,1.29,.04);
          block(trim,u,y,face+.12*sign,.06,1.3,.04);
          block(trim,u,y+.17,face+.12*sign,.95,.064,.04);
          block(wood,u,y-.75,face+.1*sign,1.36,.13,.27);
        }
      }
      block(slate,x,h+.82,face,.68,.68,.17,.785);
      block(gold,x,h+.82,face+.1*sign,.29,.29,.04,.785);
    }
  }
  // Boundary rails identify the extent of the prototype.
  for(const x of [-19.12,19.12]){
    for(let i=-52;i<=16;i+=2)block(wood,x,.59,i,.19,1.25,.19);
    for(const h of [.46,.92])block('#805539',x,h,-18,.14,.16,68);
  }
  for(const z of [-52.12,16.12]){
    for(let i=-19;i<=19;i+=2)block(wood,i,.59,z,.19,1.25,.19);
    for(const h of [.46,.92])block('#805539',0,h,z,38,.16,.14);
  }
  for(const [x,z] of lamps){
    block('#aa9279',x,.32,z,.5,.64,.5);
    add(pole,wood,x,1.42,z,.15,2.3,.15);
    block('#ffe0a0',x,2.52,z,.35,.55,.35);
    for(const i of [-1,1])for(const j of [-1,1])block(wood,x+.17*i,2.52,z+.17*j,.04,.6,.04);
    add(cone,slate,x,2.96,z,.78,.4,.78);
    add(bush,gold,x,3.17,z,.13,.22,.13);
  }
  // Plaza marker and distant roofline, beyond the playable perimeter.
  for(const [y,w,h] of [[.2,4,.4],[.6,3,.4],[1,2,.4],[2.75,1.2,3.1],[4.4,1.7,.28]])
    block(trim,0,y,-28,w,h,w);
  add(cone,slate,0,5.4,-28,2.3,1.9,2.3);
  for(const s of [-1,1]){
    block(slate,0,2.83,-28+s*.614,.96,2.41,.032);
    block(gold,0,2.98,-28+s*.644,.58,.58,.04,.785);
    block(slate,0,2.98,-28+s*.67,.41,.41,.028,.785);
    block(gold,0,2.82,-28+s*.698,.068,1.99,.025);
  }
  for(let i=0;i<58;i++){
    const a=i*2.4,x=68*Math.cos(a),z=-19+74*Math.sin(a);
    add(bush,pick(['#938a68','#879672','#a29976']),x,-4,z,45,17+rand()*23,46,0,a,0,false);
  }
  for(const [geo,groups] of batches)groups.forEach((list,shadow)=>{
    if(!list.length)return;
    const mat=new T.MeshStandardMaterial({roughness:.87,vertexColors:!!geo.attributes.color});
    if(geo===box&&!shadow)mineral(mat);
    const mesh=new T.InstancedMesh(geo,mat,list.length);
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
    mesh.castShadow=!!shadow;mesh.receiveShadow=true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  });
  return disposeSigns;
}
