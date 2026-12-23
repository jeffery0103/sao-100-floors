// node --test scripts/test_floor_024_boss_fx.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

class EventTarget {
  listeners=new Map();
  addEventListener(type,fn) { this.listeners.set(type,fn); }
  dispose() { this.listeners.get('dispose')?.(); }
}
class Vector3 {
  constructor(x=0,y=0,z=0) { this.set(x,y,z); }
  set(x,y,z) { Object.assign(this,{x,y,z}); return this; }
  copy(v) { return this.set(v.x,v.y,v.z); }
}
class Matrix4 {
  constructor() { this.elements=new Float64Array(16); }
  clone() { const m=new Matrix4(); m.elements.set(this.elements); return m; }
  makeBasis(x,y,z) {
    const e=this.elements;
    e[0]=x.x;e[1]=x.y;e[2]=x.z;e[4]=y.x;e[5]=y.y;e[6]=y.z;e[8]=z.x;e[9]=z.y;e[10]=z.z;
    return this;
  }
}
class Quaternion {
  matrix=null;
  setFromRotationMatrix(matrix) { this.matrix=matrix.clone(); return this; }
  identity() { this.matrix=null; return this; }
}
class Object3D {
  constructor() { this.position=new Vector3(); this.rotation=new Vector3(); this.scale=new Vector3(1,1,1); this.quaternion=new Quaternion(); this.matrix=new Matrix4(); }
  updateMatrix() {
    const e=this.matrix.elements,x=this.rotation.x,y=this.rotation.y,sx=this.scale.x,sy=this.scale.y,sz=this.scale.z;
    e.fill(0);
    if (this.quaternion.matrix) {
      const b=this.quaternion.matrix.elements;
      for (let i=0;i<3;i++) { e[i]=b[i]*sx; e[4+i]=b[4+i]*sy; e[8+i]=b[8+i]*sz; }
    } else if (Math.abs(x+Math.PI/2)<1e-8) {
      e[0]=Math.cos(y)*sx; e[2]=-Math.sin(y)*sx;
      e[4]=-Math.sin(y)*sy; e[6]=-Math.cos(y)*sy;
      e[9]=sz;
    } else { e[0]=sx; e[5]=sy; e[10]=sz; }
    e[12]=this.position.x; e[13]=this.position.y; e[14]=this.position.z; e[15]=1;
    return this.matrix;
  }
}
class Geometry extends EventTarget {
  attributes={};
  setAttribute(name,value) { this.attributes[name]=value; return this; }
  translate() { return this; }
}
class PlaneGeometry extends Geometry {}
class Attribute {
  constructor(array,itemSize) { this.array=array; this.itemSize=itemSize; this.needsUpdate=false; }
  setXYZW(i,x,y,z,w) { this.array.set([x,y,z,w],i*4); }
}
class Color {
  constructor(value=0) { this.value=value; }
  clone() { return new Color(this.value); }
}
class Material extends EventTarget {
  constructor(options={}) { super(); Object.assign(this,options); this.userData={}; }
}
class Mesh extends EventTarget {
  constructor(geometry,material) {
    super(); Object.assign(this,{geometry,material,visible:true,position:new Vector3(),rotation:new Vector3(),scale:new Vector3(1,1,1)});
  }
}
class InstancedMesh extends Mesh {
  constructor(geometry,material,count) {
    super(geometry,material); this.count=count; this.instanceMatrix={needsUpdate:false}; this.matrices=[];
  }
  setMatrixAt(i,m) { this.matrices[i]=m.clone(); }
}
class Scene {
  children=[];
  add(o) { if (!this.children.includes(o)) this.children.push(o); }
  remove(o) { this.children=this.children.filter(child=>child!==o); }
}
const fakeThree={
  Vector3, Object3D, Matrix4, PlaneGeometry, InstancedBufferAttribute:Attribute, Mesh, InstancedMesh,
  ShaderMaterial:Material, Color, DoubleSide:2, CustomBlending:3, OneFactor:1, OneMinusSrcAlphaFactor:4,
  MathUtils:{clamp:(v,a,b)=>Math.max(a,Math.min(b,v))},
  UniformsUtils:{clone:uniforms=>Object.fromEntries(Object.entries(uniforms).map(([k,v])=>[k,{value:v.value?.clone?.()??v.value}]))}
};
globalThis.__bossFxTestThree=fakeThree;
const path=new URL('../docs/demos/floor-024/boss-fx.js',import.meta.url);
const source=readFileSync(path,'utf8').replace("import * as T from 'three';",'const T=globalThis.__bossFxTestThree;');
const {createBossFx}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const length=(matrix,column)=>Math.hypot(...[0,1,2].map(row=>matrix.elements[column*4+row]));
const forward=(matrix)=>[0,1,2].map(row=>matrix.elements[4+row]/length(matrix,1));
const near=(actual,expected)=>actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-6,`${actual} != ${expected}`));

test('shader effects use one hidden-until-active instanced draw with the requested API',()=>{
  assert.match(source,/lane\(x,y,z,yaw,length,width,k,time\)/);
  assert.match(source,/current\(x,y,z,yaw,width,depth,k,time\)/);
  assert.match(source,/edge\(x,y,z,size,k,time\)/);
  assert.match(source,/hit\(x,y,z,strength\)/);
  assert.match(source,/phase\(x,y,z\)/);
  assert.doesNotMatch(source,/BOSS_FX_DRAW_LIMIT|sweep\(|gill\(/);
  const scene=new Scene(),fx=createBossFx(scene);
  const instanced=scene.children.find(o=>o instanceof InstancedMesh);
  assert.ok(instanced); assert.equal(scene.children.length,3);
  fx.update(0); assert.equal(instanced.visible,false); assert.equal(instanced.count,0);

  fx.lane(1,2,3,0,12,4,.7,1);
  fx.update(0);
  assert.equal(instanced.visible,true); assert.equal(instanced.count,1);
  near(forward(instanced.matrices[0]),[0,0,1]);
  assert.equal(length(instanced.matrices[0],0),4);
  assert.equal(length(instanced.matrices[0],1),12);
  assert.equal(instanced.matrices[0].elements[12],1);
  assert.equal(instanced.matrices[0].elements[14],9,'lane extends from its supplied start');
  assert.ok(Math.abs(instanced.geometry.attributes.aState.array[1]-.7)<1e-6);
  fx.lane(1,2,3,0,12,4,0,1); fx.update(0);
  assert.equal(instanced.visible,false); assert.equal(instanced.count,0,'k=0 hides the lane');
  fx.lane(1,2,3,Math.PI/2,12,4,.7,1); fx.update(0);
  near(forward(instanced.matrices[0]),[1,0,0]);
  assert.equal(instanced.matrices[0].elements[12],7);
  assert.ok(Math.abs(instanced.matrices[0].elements[14]-3)<1e-6);
  fx.lane(1,2,3,Math.PI/2,34,4,.7,1); fx.update(0);
  assert.ok(Math.abs(instanced.matrices[0].elements[12]-18)<1e-6);
  assert.ok(Math.abs(instanced.matrices[0].elements[12]-34/2-1)<1e-6,'changing length keeps the supplied origin fixed');
  assert.match(source,/vExtent=length\(instanceMatrix\[1\]\.xyz\)/);
  assert.match(source,/travel=vUv\.y\*vExtent/);
  assert.match(source,/arrowSpacing=7\./);
  assert.match(source,/smoothstep\(\.10,\.26,arrowEdge\)/,'lane arrows use at least 0.3 m shader stroke width');
  assert.match(source,/currentLane=floor\(\(crossMeters\+2\.\)\/4\.\)/);
  assert.match(source,/currentTravel=travel-uTime\*2\.4/,'current marks scroll downstream');
  assert.match(source,/smoothstep\(1\.25,1\.65,abs\(currentPhase-3\.5\)\)/,'current marks are several metres long');
  assert.match(source,/smoothstep\(\.1,\.25,abs\(laneCross\)\)/,'current marks are narrow streamwise ribbons');
  assert.match(source,/smoothstep\(\.10,\.26,currentArrowEdge\)/,'current arrow strokes are at least 0.3 m wide');
  assert.doesNotMatch(source,/currentline|wavefront/,'current shader has no transverse/checkerboard pattern');

  fx.lane(1,2,3,0,12,4,0,1);
  fx.current(0,5,0,0,10,3,.6,2); fx.update(0);
  assert.equal(instanced.count,1); near(forward(instanced.matrices[0]),[0,0,1]);
  assert.equal(length(instanced.matrices[0],0),10); assert.equal(length(instanced.matrices[0],1),3);
  fx.current(0,5,0,Math.PI/2,10,3,.6,2); fx.update(0);
  near(forward(instanced.matrices[0]),[1,0,0]);
  fx.edge(0,3,0,2,.8,2); fx.update(0);
  assert.equal(instanced.count,2); assert.equal(length(instanced.matrices[1],0),2);
  assert.match(source,/center\+vec4\(position\.xy\*size/,'edge and hit use camera-facing shader billboards');
  fx.edge(0,0,0,2,0,2); fx.update(0);
  assert.equal(instanced.count,1,'edge k=0 removes only that persistent effect');
  fx.dispose();
});

test('ring tail uses world metres; ring and wall preserve signatures, hide at zero, and dispose resources',()=>{
  const scene=new Scene(),fx=createBossFx(scene);
  const [ring,wall,instances]=scene.children,events=[];
  for (const resource of [ring.geometry,ring.material,wall.geometry,wall.material,instances.geometry,instances.material]) resource.addEventListener('dispose',()=>events.push(resource));
  fx.ring(0,0,0,8,.6,0,1); fx.wall(0,0,0,0,10,2,0,1);
  assert.equal(ring.visible,false); assert.equal(wall.visible,false);
  fx.ring(0,0,0,8,.6,.5,1); fx.wall(0,0,0,0,10,2,.5,1);
  assert.equal(ring.material.uniforms.uRadius.value,8);
  assert.equal(ring.material.uniforms.uWidth.value,.6);
  assert.equal(ring.material.uniforms.uSize.value,23.2);
  assert.match(ring.material.fragmentShader,/exp\(-\(uRadius-r\)\*1\.6\)/);
  assert.match(ring.material.fragmentShader,/float r=length\(vAt\)/);
  assert.equal(ring.visible,true); assert.equal(wall.visible,true);
  fx.dispose();
  assert.equal(scene.children.length,0); assert.equal(events.length,6);
});

test('hit billboards and phase ring stays ground-aligned; both one-shots expire',()=>{
  const scene=new Scene(),fx=createBossFx(scene),mesh=scene.children[2];
  fx.hit(0,2,0,.8); fx.phase(0,.1,0); fx.update(0);
  assert.equal(mesh.count,2); assert.equal(mesh.visible,true);
  assert.equal(mesh.geometry.attributes.aState.array[0],3);
  assert.equal(mesh.geometry.attributes.aState.array[4],4);
  assert.equal(mesh.geometry.attributes.aState.array[2],0,'dt=0 holds one-shot progress');
  assert.equal(mesh.matrices[0].elements[12],0); assert.equal(mesh.matrices[1].elements[13],.14);
  near([mesh.matrices[1].elements[8],mesh.matrices[1].elements[9],mesh.matrices[1].elements[10]],[0,1,0]);
  assert.equal((source.match(/\*strength/g)??[]).length,1,'hit strength is applied once');
  fx.update(.4); assert.equal(mesh.count,1,'hit expires after its flash');
  fx.update(.8); assert.equal(mesh.count,0); assert.equal(mesh.visible,false);
  fx.dispose();
});

test('hit and phase do not reset the shared shader clock',()=>{
  const scene=new Scene(),fx=createBossFx(scene),mesh=scene.children[2];
  fx.lane(0,0,0,0,32,4,.8,4.25); fx.update(0);
  assert.equal(mesh.material.uniforms.uTime.value,4.25);
  fx.hit(0,1,0,.7); fx.phase(0,0,0); fx.update(0);
  assert.equal(mesh.material.uniforms.uTime.value,4.25);
  fx.dispose();
});

test('calm mode halves shader intensity without changing the draw budget',()=>{
  const scene=new Scene(),fx=createBossFx(scene,{calm:true}),mesh=scene.children[2];
  fx.lane(0,0,0,0,4,2,1,0); fx.update(0);
  assert.equal(mesh.count,1); assert.equal(mesh.geometry.attributes.aState.array[3],.5);
  assert.equal(mesh.material.premultipliedAlpha,true);
  assert.equal(mesh.material.blendSrc,fakeThree.OneFactor);
  assert.equal(mesh.material.blendDst,fakeThree.OneMinusSrcAlphaFactor);
  fx.dispose();
});
